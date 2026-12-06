// A whole game: rounds, fights, damage and placement (docs/game-spec.md sections 9 and 10).

import { simulateCombat, type CombatInput, type CombatResult, type PlacedUnit } from '../combat/combat.js';
import { teamTraitCounts } from '../combat/fighters.js';
import { activeTrait, traitLevelsOf } from '../combat/traits.js';
import { XP } from '../data/economy.js';
import { COMBINED_ITEM_IDS, isBoundToTheOne, isRingOfPower } from '../combat/items.js';
import { GIFT_ROUNDS } from '../data/gifts.js';
import { RING } from '../data/ring.js';
import { COMPONENTS, type ItemId } from '../data/items.js';
import { COUNCIL, MATCHMAKING, PLAYERS, STARTING_KIT, type RoundType } from '../data/rounds.js';
import { FORGE } from '../data/traits.js';
import { UNITS, type Cost, type UnitId } from '../data/units.js';
import { createRng, deriveSeed, randomInt, randomSeed, shuffle, type Rng } from '../rng.js';
import { pickGroups, rollCouncilOptions, type CouncilOption } from './council.js';
import { pairPlayers } from './matchmaking.js';
import { placeOf, unitAt, type Place } from './places.js';
import { Player, baseIncome, type PlayerView } from './player.js';
import { Pool } from './pool.js';
import { Ring, type RingView } from './ring.js';
import { RingSupply, type RingSupplyView } from './ring-supply.js';
import { OK, checkAction, fail, type ActionResult } from './rules.js';
import { nextRound, playerDamage, pveRound, roundType } from './schedule.js';

export interface GameConfig {
  /** 32-bit integer. */
  readonly seed: number;
  /** 2 to 8. */
  readonly players: number;
}

export type Action =
  | { readonly type: 'buy'; readonly slot: number }
  | { readonly type: 'sell'; readonly from: Place }
  | { readonly type: 'move'; readonly from: Place; readonly to: Place }
  | { readonly type: 'reroll' }
  | { readonly type: 'buyXp' }
  | { readonly type: 'lock'; readonly locked: boolean }
  /** Gives the player's item at this index to the unit at `to`. */
  | { readonly type: 'equip'; readonly item: number; readonly to: Place }
  /** Combines the player's component at `item` with the one at `with`, whose place the combined item takes. */
  | { readonly type: 'combine'; readonly item: number; readonly with: number }
  /** Spends a Smith's Tongs to take every item off the unit at `from`. */
  | { readonly type: 'removeItems'; readonly from: Place }
  /** Takes the Gift at this index of the player's offer. */
  | { readonly type: 'gift'; readonly option: number }
  | { readonly type: 'rerollGifts' }
  /** The One Ring's holder gives it to the unit at `to`. */
  | { readonly type: 'ring'; readonly to: Place }
  | { readonly type: 'destroyRing' }
  | { readonly type: 'pick'; readonly option: number };

/**
 * `fight` comes between a round's fights and the next round, while the fights play: players may
 * shop and use their bench, but the board stays as it fought (section 9.4).
 */
export type Phase = 'council' | 'planning' | 'fight' | 'over';

export interface CouncilOptionView {
  readonly unitId: UnitId;
  /** An item component or a Ring of Power; null for the option that brings the One Ring. */
  readonly item: ItemId | null;
  readonly ring: boolean;
  readonly pickedBy: number | null;
}

export interface CouncilState {
  readonly options: readonly CouncilOptionView[];
  /** The groups that pick in turn, as seats. */
  readonly groups: readonly (readonly number[])[];
  /** The index of the group whose turn it is. */
  readonly group: number;
}

export interface PoolView {
  count(unitId: UnitId): number;
  countOfCost(cost: Cost): number;
}

/** A read-only view of the game. */
export interface GameState {
  readonly stage: number;
  readonly round: number;
  readonly type: RoundType;
  readonly phase: Phase;
  /** Goes up whenever the game moves on: to a new Council group, to planning, or to the end. */
  readonly turn: number;
  readonly players: readonly PlayerView[];
  /** Set during a Council. */
  readonly council: CouncilState | null;
  /** The One Ring, which everyone can see (section 9.11). */
  readonly ring: RingView;
  /** The Rings of Power left in the supply (section 9.12). */
  readonly ringSupply: RingSupplyView;
  readonly pool: PoolView;
}

export interface FightReport {
  readonly kind: 'pvp' | 'ghost' | 'pve';
  /** The seat of team A. */
  readonly home: number;
  /** The seat of team B, the ghost's owner, or null for PvE. */
  readonly away: number | null;
  /** Enough to replay the fight with `createCombat`. */
  readonly input: CombatInput;
  readonly result: CombatResult;
}

/** The gold a player earned from a round's fights, by where it came from (sections 8.2, 9.7 and 9.12). */
export interface RoundGold {
  readonly seat: number;
  /** For a PvP or ghost win. */
  readonly win: number;
  /** For the win or loss streak. */
  readonly streak: number;
  /** A PvE round's loot. */
  readonly loot: number;
  /** The Seven's gold. */
  readonly rings: number;
}

export interface RoundReport {
  readonly stage: number;
  readonly round: number;
  readonly fights: readonly FightReport[];
  /** Damage taken, in seat order, for players who took any. */
  readonly damage: readonly { readonly seat: number; readonly amount: number }[];
  /** The gold the fights earned, in seat order, for players who earned any; it is paid when the fight phase ends. */
  readonly gold: readonly RoundGold[];
  /** Seats eliminated this round, best place first. */
  readonly eliminated: readonly number[];
  /** The place each seat in `eliminated` finishes in, in the same order. */
  readonly places: readonly number[];
  /** The components the forge of Erebor made, in seat order, for players it made any; paid with the gold. */
  readonly forged: readonly { readonly seat: number; readonly items: readonly ItemId[] }[];
}

export interface Game {
  readonly state: GameState;
  /** Applies a player's action. One that isn't allowed returns ok: false and changes nothing. */
  act(seat: number, action: Action): ActionResult;
  /**
   * Ends the current step: a Council group's turn (returning null); planning, by running the fights
   * and going on to the next round (returning the fights' report); or the fight phase, by going on
   * to the next round (returning null).
   */
  advance(): RoundReport | null;
  /**
   * Ends planning by running the fights, and stays in the fight phase, where players may shop and
   * use their bench while the fights play, until `advance()` goes on to the next round.
   */
  fight(): RoundReport;
  isOver(): boolean;
  /**
   * Gives a player gold, for a test start only (`docs/game-spec.md` section 12, Test starts): it is
   * not an action, so no player can ask for it, and a game played normally never calls it.
   */
  grantGold(seat: number, gold: number): void;
}

/** Random stream numbers (section 4): the game's own, then one per player's shop and one per player's Gifts. */
const GAME_STREAM = 0;
const SHOP_STREAM = 1;
const GIFT_STREAM = 20;

class GameImpl implements Game, GameState {
  stage = 1;
  round = 1;
  type: RoundType = 'pve';
  phase: Phase = 'planning';
  turn = 0;
  council: { options: CouncilOption[]; groups: number[][]; group: number } | null = null;
  readonly pool = new Pool();
  readonly ring = new Ring();
  readonly ringSupply = new RingSupply();
  readonly players: Player[];
  private readonly rng: Rng;
  private nextUnitId = 0;
  /** Gold, items and Smith's Tongs the fights earned, paid when the fight phase ends (section 9.4). */
  private earned: { readonly player: Player; win: number; streak: number; loot: number; rings: number; readonly items: ItemId[]; tongs: number }[] = [];
  /** The players this round's fights knocked out, best place first, placed when the fight phase ends (section 9.9). */
  private knockedOut: Player[] = [];

  constructor(config: GameConfig) {
    validate(config);
    this.rng = createRng(deriveSeed(config.seed, GAME_STREAM));
    const context = { pool: this.pool, ring: this.ring, nextUnitId: () => this.nextUnitId++ };
    this.players = Array.from(
      { length: config.players },
      (_, seat) =>
        new Player(seat, context, createRng(deriveSeed(config.seed, SHOP_STREAM + seat)), createRng(deriveSeed(config.seed, GIFT_STREAM + seat))),
    );
    this.giveStartingKits();
    this.startRound();
  }

  get state(): GameState {
    return this;
  }

  isOver(): boolean {
    return this.phase === 'over';
  }

  grantGold(seat: number, gold: number): void {
    const player = this.players[seat];
    if (player === undefined || !Number.isInteger(gold) || gold < 0) throw new Error(`Can't grant ${gold} gold to seat ${seat}.`);
    player.gold += gold;
  }

  act(seat: number, action: Action): ActionResult {
    const player = Number.isInteger(seat) ? this.players[seat] : undefined;
    if (player === undefined) return fail('There is no such seat.');
    const check = checkAction(player, this, action);
    if (!check.ok) return check;
    switch (action.type) {
      case 'pick':
        this.pick(player, action.option);
        return OK;
      case 'buy':
        return player.buy(action.slot, this.phase === 'fight');
      case 'sell':
        return player.sell(action.from, this.phase === 'fight');
      case 'move':
        return player.move(action.from, action.to, this.phase === 'fight');
      case 'reroll':
        return player.reroll();
      case 'buyXp':
        return player.buyXp();
      case 'lock':
        return player.setLock(action.locked);
      case 'equip':
        return player.equip(action.item, action.to);
      case 'combine':
        return player.combineItems(action.item, action.with);
      case 'removeItems':
        return player.removeItems(action.from);
      case 'gift':
        return player.pickGift(action.option);
      case 'rerollGifts':
        return player.rerollGifts();
      case 'ring':
        this.ring.bear(unitAt(player, action.to)!.id);
        return OK;
      case 'destroyRing':
        this.destroyRing(player);
        return OK;
    }
  }

  advance(): RoundReport | null {
    if (this.phase === 'over') throw new Error('The game is over.');
    if (this.phase === 'council') {
      // Time is up for the group: everyone in it who hasn't picked gets a random option.
      const council = this.council!;
      for (const seat of council.groups[council.group]!) {
        if (council.options.some((o) => o.pickedBy === seat)) continue;
        // Nobody is forced to take the One Ring.
        const left = council.options.filter((o) => o.pickedBy === null && !o.ring);
        if (left.length > 0) this.give(this.players[seat]!, left[randomInt(this.rng, left.length)]!);
      }
      this.nextCouncilGroup();
      return null;
    }
    if (this.phase === 'fight') {
      this.endFights();
      return null;
    }
    const report = this.fight();
    this.endFights();
    return report;
  }

  fight(): RoundReport {
    if (this.phase !== 'planning') throw new Error('Fights start from planning.');
    // Offers left unpicked are picked at random before the fights.
    for (const player of this.living()) player.autoPickGift();
    const report = this.runFights();
    this.phase = 'fight';
    return report;
  }

  /**
   * Ends the fight phase: the merges that waited for the board are made, the fights' gold, loot and
   * Smith's Tongs are paid, the players they knocked out are placed, and the next round starts, unless the game
   * is over.
   */
  private endFights(): void {
    for (const player of this.players) player.mergeWaiting();
    this.payEarnings();
    this.eliminate();
    if (!this.isOver()) this.goToNextRound();
  }

  private payEarnings(): void {
    for (const { player, win, streak, loot, rings, items, tongs } of this.earned) {
      player.gold += win + streak + loot + rings;
      player.items.push(...items);
      player.tongs += tongs;
    }
    this.earned = [];
  }

  /** What a player has earned from this round's fights so far. */
  private earnings(player: Player): GameImpl['earned'][number] {
    let entry = this.earned.find((e) => e.player === player);
    if (entry === undefined) {
      entry = { player, win: 0, streak: 0, loot: 0, rings: 0, items: [], tongs: 0 };
      this.earned.push(entry);
    }
    return entry;
  }

  // Rounds

  private living(): Player[] {
    return this.players.filter((p) => p.placement === null);
  }

  /** Section 9.2. */
  private startRound(): void {
    this.turn++;
    this.type = roundType(this.stage, this.round);
    if (this.type === 'council') {
      this.phase = 'council';
      this.council = {
        options: this.offerRingsOfPower(this.offerRing(rollCouncilOptions(this.pool, this.stage, this.rng))),
        groups: pickGroups(this.living(), this.rng),
        group: 0,
      };
      return;
    }
    this.phase = 'planning';
    this.corruptRing();
    for (const player of this.living()) {
      for (const auto of XP.automatic) if (auto.stage === this.stage && auto.round === this.round) player.reachLevel(auto.level);
      player.collectIncome(baseIncome(this.stage, this.round));
      if (this.stage >= XP.perRoundFromStage) player.addRoundXp(XP.perRound);
      player.startRound();
    }
    const refreshing = this.living().filter((p) => !p.shopLocked);
    for (const player of refreshing) player.returnShop();
    for (const player of refreshing) player.rollShop();
    const tier = GIFT_ROUNDS[`${this.stage}-${this.round}`];
    if (tier !== undefined) for (const player of this.living()) player.offerGifts(tier);
  }

  /** Each player, in seat order, gets a random 1★ unit and component, and the kit's Smith's Tongs, which draw nothing (section 9.1). */
  private giveStartingKits(): void {
    for (const player of this.players) {
      const costs = STARTING_KIT.costs.filter((cost) => this.pool.countOfCost(cost) > 0);
      if (costs.length > 0) player.gain(this.pool.takeOfCost(costs[randomInt(this.rng, costs.length)]!, this.rng));
      for (let i = 0; i < STARTING_KIT.components; i++) player.items.push(COMPONENTS[randomInt(this.rng, COMPONENTS.length)]!);
      player.tongs += STARTING_KIT.tongs;
    }
  }

  private goToNextRound(): void {
    [this.stage, this.round] = nextRound(this.stage, this.round);
    this.startRound();
  }

  // Council (section 9.6)

  private pick(player: Player, option: number): void {
    const council = this.council!;
    this.give(player, council.options[option]!);
    if (council.groups[council.group]!.every((seat) => council.options.some((o) => o.pickedBy === seat))) this.nextCouncilGroup();
  }

  /** Gives a player a Council option. A unit with no room waits for it (section 7.2). */
  private give(player: Player, option: CouncilOption): void {
    option.pickedBy = player.seat;
    if (option.item !== null) player.items.push(option.item);
    player.gain(option.unitId);
    // Bilbo brings the Ring: he bears it if the player now owns him.
    if (option.ring) this.ring.take(player.seat, player.firstOwned('bilbo')?.id ?? null);
  }

  private nextCouncilGroup(): void {
    const council = this.council!;
    council.group++;
    if (council.group < council.groups.length) {
      this.turn++;
      return;
    }
    for (const option of council.options) {
      if (option.pickedBy !== null) continue;
      this.pool.put(option.unitId);
      if (option.ring) this.ring.decline();
      if (option.item !== null && isRingOfPower(option.item)) this.ringSupply.putBack(option.item);
    }
    this.council = null;
    this.goToNextRound();
  }

  // The One Ring (section 9.11)

  /** Makes the last option bring the Ring, with Bilbo if a copy is left, when the Ring is waiting. */
  private offerRing(options: CouncilOption[]): CouncilOption[] {
    const last = options.at(-1);
    if (last === undefined || !this.ring.offer(this.stage)) return options;
    if (this.pool.count('bilbo') > 0) {
      this.pool.put(last.unitId);
      this.pool.take('bilbo');
      last.unitId = 'bilbo';
    }
    last.item = null;
    last.ring = true;
    return options;
  }

  /** Corruption at the start of a round with a bearer; every other round for a Hobbit. At 10 the bearer is lost. */
  private corruptRing(): void {
    const { ring } = this;
    if (ring.state !== 'held' || ring.bearer === null) return;
    const holder = this.players[ring.holder!]!;
    const place = placeOf(holder, ring.bearer);
    const bearer = place === null ? null : unitAt(holder, place);
    if (bearer !== null && ring.corrupt(UNITS[bearer.unitId].origin === 'hobbit')) holder.remove(bearer.id);
  }

  /** A held Ring with no bearer goes to a random unit on its holder's board. */
  private equipRing(): void {
    const seat = this.ring.unworn;
    if (seat === null) return;
    const board = this.players[seat]!.board.filter((u) => u !== null);
    if (board.length > 0) this.ring.bear(board[randomInt(this.rng, board.length)]!.id);
  }

  /** Mount Doom: the holder's Hobbit bearer throws the Ring in, for a reward (section 9.11). */
  private destroyRing(player: Player): void {
    this.ring.destroy();
    // The Three fade and the Nine are undone, everywhere and for good.
    for (const p of this.living()) p.dropItems(isBoundToTheOne);
    this.ringSupply.retireBound();
    player.gold += RING.destroy.gold;
    for (let i = 0; i < RING.destroy.combinedItems; i++) player.items.push(COMBINED_ITEM_IDS[randomInt(this.rng, COMBINED_ITEM_IDS.length)]!);
  }

  // Rings of Power (section 9.12)

  /**
   * Gives the last options that don't bring the One Ring a Ring of Power instead of their
   * component, from the 2-4 Council on, while the supply has any. Each is drawn weighted by copies.
   */
  private offerRingsOfPower(options: CouncilOption[]): CouncilOption[] {
    const { fromStage, options: count } = COUNCIL.ringsOfPower;
    if (this.stage < fromStage) return options;
    for (const option of options.filter((o) => !o.ring).slice(-count)) {
      const drawn = this.ringSupply.draw(this.rng);
      if (drawn === null) break;
      option.item = drawn;
    }
    return options;
  }

  // Fights and results (sections 9.4 and 9.9)

  private runFights(): RoundReport {
    const living = this.living();
    for (const player of living) player.fillBoard();
    this.equipRing();
    this.heatForges(living);
    const fights: FightReport[] = [];
    const run = (kind: FightReport['kind'], home: Player, away: Player | null, B: readonly PlacedUnit[]) => {
      const input: CombatInput = {
        seed: randomSeed(this.rng),
        stage: this.stage,
        teams: { A: home.placements(), B },
        gifts: { A: [...home.gifts], B: away === null ? [] : [...away.gifts] },
        // The Nine grow with the One Ring's Corruption while it is held.
        ...(this.ring.state === 'held' ? { oneRingCorruption: this.ring.corruption } : {}),
      };
      fights.push({ kind, home: home.seat, away: away?.seat ?? null, input, result: simulateCombat(input) });
    };
    if (this.type === 'pve') {
      const monsters = pveRound(this.stage, this.round).monsters.map((m): PlacedUnit => ({ ...m, star: 1, items: [] }));
      for (const player of living) run('pve', player, null, monsters);
    } else {
      const pairings = pairPlayers(
        living.map((p) => p.seat),
        (seat) => this.players[seat]!.recentOpponents,
        this.rng,
      );
      for (const { home, away, ghost } of pairings) {
        run(ghost ? 'ghost' : 'pvp', this.players[home]!, this.players[away]!, this.players[away]!.placements());
      }
    }

    const hpBefore = new Map(living.map((p) => [p.seat, p.hp]));
    const damage = new Map<number, number>();
    const hurt = (seat: number, amount: number) => damage.set(seat, (damage.get(seat) ?? 0) + amount);
    for (const { kind, home, away, result } of fights) {
      const { outcome, survivors } = result;
      if (outcome !== 'A') hurt(home, playerDamage(this.stage, survivors.B));
      if (kind === 'pvp' && outcome !== 'B') hurt(away!, playerDamage(this.stage, survivors.A));
      if (kind !== 'pve') earnPvp(this.earnings(this.players[home]!), this.players[home]!.recordPvp(outcome === 'A'));
      if (kind === 'pvp') earnPvp(this.earnings(this.players[away!]!), this.players[away!]!.recordPvp(outcome === 'B'));
    }
    for (const [seat, amount] of damage) this.players[seat]!.hp -= amount;

    if (this.type === 'pve') {
      const { loot } = pveRound(this.stage, this.round);
      for (const player of living.filter((p) => !p.eliminated)) {
        const earned = this.earnings(player);
        for (let i = 0; i < loot.components; i++) earned.items.push(COMPONENTS[randomInt(this.rng, COMPONENTS.length)]!);
        earned.loot += loot.gold;
        // Smith's Tongs are fixed, and draw nothing.
        earned.tongs += loot.tongs;
      }
    }
    // The forge of Erebor's components, after every player's loot, in seat order.
    const forged: { seat: number; items: ItemId[] }[] = [];
    for (const player of living.filter((p) => !p.eliminated)) {
      const items: ItemId[] = [];
      while (player.forgeHeat >= FORGE.heatPerComponent) {
        player.forgeHeat -= FORGE.heatPerComponent;
        items.push(COMPONENTS[randomInt(this.rng, COMPONENTS.length)]!);
      }
      this.earnings(player).items.push(...items);
      if (items.length > 0) forged.push({ seat: player.seat, items });
    }
    for (const player of living.filter((p) => !p.eliminated)) this.earnings(player).rings += player.ringGold();
    this.ring.afterFights(fights, (seat) => this.players[seat]!.firstOnBoard('gollum')?.id ?? null);
    for (const { kind, home, away } of fights) {
      if (kind !== 'pve') remember(this.players[home]!, away!);
      if (kind === 'pvp') remember(this.players[away!]!, home);
    }

    // The order the knocked-out players finish in is settled now; they are placed when the fight
    // phase ends, so they can shop while the fights play, like everyone else.
    // The shuffle settles full ties; the sort is stable.
    this.knockedOut = shuffle(
      this.rng,
      living.filter((p) => p.eliminated),
    ).sort((a, b) => b.hp - a.hp || hpBefore.get(b.seat)! - hpBefore.get(a.seat)!);
    const left = living.length - this.knockedOut.length;
    return {
      stage: this.stage,
      round: this.round,
      fights,
      damage: [...damage].sort(([a], [b]) => a - b).map(([seat, amount]) => ({ seat, amount })),
      gold: this.earned
        .filter((e) => e.win + e.streak + e.loot + e.rings > 0)
        .map(({ player, win, streak, loot, rings }) => ({ seat: player.seat, win, streak, loot, rings }))
        .sort((a, b) => a.seat - b.seat),
      eliminated: this.knockedOut.map((p) => p.seat),
      places: this.knockedOut.map((_, i) => left + 1 + i),
      forged,
    };
  }

  /**
   * The forge of Erebor (section 9.4, step 1): every living player in seat order whose Dwarf trait
   * is active, counted as fights count it, gains its heat for the round's fight. Draws nothing.
   */
  private heatForges(living: readonly Player[]): void {
    for (const player of living) {
      const dwarf = activeTrait(traitLevelsOf(teamTraitCounts(player.placements(), player.gifts)), 'dwarf');
      if (dwarf !== undefined) player.forgeHeat += dwarf.forgeHeat;
    }
  }

  /** Places the players knocked out this round and ends the game if one or none is left (section 9.9). */
  private eliminate(): void {
    const out = this.knockedOut;
    this.knockedOut = [];
    const left = this.living().length - out.length;
    out.forEach((player, i) => {
      player.placement = left + 1 + i;
      // Rings of Power go back to the supply; the other items and Smith's Tongs are lost.
      for (const id of player.ringsOfPower()) this.ringSupply.putBack(id);
      player.returnEverything();
      this.ring.holderOut(player.seat);
    });
    if (left <= 1) {
      for (const player of this.living()) player.placement = 1;
      this.phase = 'over';
      this.turn++;
    }
  }
}

function earnPvp(earned: { win: number; streak: number }, gold: { readonly win: number; readonly streak: number }): void {
  earned.win += gold.win;
  earned.streak += gold.streak;
}

function remember(player: Player, opponent: number): void {
  player.recentOpponents.push(opponent);
  if (player.recentOpponents.length > MATCHMAKING.recentOpponents) player.recentOpponents.shift();
}

function validate(config: GameConfig): void {
  if (!Number.isInteger(config.seed)) throw new Error(`The seed must be an integer, not ${config.seed}.`);
  if (!Number.isInteger(config.players) || config.players < PLAYERS.min || config.players > PLAYERS.max) {
    throw new Error(`A game has ${PLAYERS.min} to ${PLAYERS.max} players, not ${config.players}.`);
  }
}

export function createGame(config: GameConfig): Game {
  return new GameImpl(config);
}
