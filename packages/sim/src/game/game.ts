import { simulateCombat, type CombatInput, type PlacedUnit } from '../combat/combat.js';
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
import { createStreamRng, isGameSeed, randomInt, randomSeed, shuffle, type GameSeed, type Rng } from '../rng.js';
import { pickGroups, rollCouncilOptions, type CouncilOption } from './council.js';
import { pairPlayers } from './matchmaking.js';
import { placeOf, unitAt, type Place } from './places.js';
import { Player, type PlayerView } from './player.js';
import { Pool } from './pool.js';
import { Ring, type RingView } from './ring.js';
import { RingSupply, type RingSupplyView } from './ring-supply.js';
import { OK, checkAction, fail, type ActionResult } from './rules.js';
import type { FightReport, RoundReport } from './reports.js';
import { baseIncome, nextRound, playerDamage, pveRound, roundType } from './schedule.js';

export type { FightReport, RoundGold, RoundReport } from './reports.js';

export interface GameConfig {
  readonly seed: GameSeed;
  readonly players: number;
}

export type Action =
  | { readonly type: 'buy'; readonly slot: number }
  | { readonly type: 'sell'; readonly from: Place }
  | { readonly type: 'move'; readonly from: Place; readonly to: Place }
  | { readonly type: 'reroll' }
  | { readonly type: 'buyXp' }
  | { readonly type: 'lock'; readonly locked: boolean }
  | { readonly type: 'equip'; readonly item: number; readonly to: Place }
  | { readonly type: 'combine'; readonly item: number; readonly with: number }
  | { readonly type: 'removeItems'; readonly from: Place }
  | { readonly type: 'gift'; readonly option: number }
  | { readonly type: 'rerollGifts' }
  | { readonly type: 'ring'; readonly to: Place }
  | { readonly type: 'destroyRing' }
  | { readonly type: 'pick'; readonly option: number };

export type Phase = 'council' | 'planning' | 'fight' | 'over';

export interface CouncilOptionView {
  readonly unitId: UnitId;
  readonly item: ItemId | null;
  readonly ring: boolean;
  readonly pickedBy: number | null;
}

export interface CouncilState {
  readonly options: readonly CouncilOptionView[];
  readonly groups: readonly (readonly number[])[];
  readonly group: number;
}

export interface PoolView {
  count(unitId: UnitId): number;
  countOfCost(cost: Cost): number;
}

export interface GameState {
  readonly stage: number;
  readonly round: number;
  readonly type: RoundType;
  readonly phase: Phase;
  readonly turn: number;
  readonly players: readonly PlayerView[];
  readonly council: CouncilState | null;
  readonly ring: RingView;
  readonly ringSupply: RingSupplyView;
  readonly pool: PoolView;
}

export interface Game {
  readonly state: GameState;
  act(seat: number, action: Action): ActionResult;
  advance(): RoundReport | null;
  fight(): RoundReport;
  isOver(): boolean;
  grantGold(seat: number, gold: number): void;
}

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
  private earned: { readonly player: Player; win: number; streak: number; loot: number; rings: number; readonly items: ItemId[]; tongs: number }[] = [];
  private knockedOut: Player[] = [];

  constructor(config: GameConfig) {
    validate(config);
    this.rng = createStreamRng(config.seed, GAME_STREAM);
    const context = { pool: this.pool, ring: this.ring, nextUnitId: () => this.nextUnitId++ };
    this.players = Array.from(
      { length: config.players },
      (_, seat) =>
        new Player(seat, context, createStreamRng(config.seed, SHOP_STREAM + seat), createStreamRng(config.seed, GIFT_STREAM + seat)),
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
      const council = this.council!;
      for (const seat of council.groups[council.group]!) {
        if (council.options.some((o) => o.pickedBy === seat)) continue;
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
    for (const player of this.living()) player.autoPickGift();
    const report = this.runFights();
    this.phase = 'fight';
    return report;
  }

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

  private earnings(player: Player): GameImpl['earned'][number] {
    let entry = this.earned.find((e) => e.player === player);
    if (entry === undefined) {
      entry = { player, win: 0, streak: 0, loot: 0, rings: 0, items: [], tongs: 0 };
      this.earned.push(entry);
    }
    return entry;
  }

  private living(): Player[] {
    return this.players.filter((p) => p.placement === null);
  }

  private startRound(): void {
    this.turn++;
    const paidAtCouncil = this.type === 'council';
    this.type = roundType(this.stage, this.round);
    if (this.type === 'council') {
      for (const player of this.living()) player.collectIncome(baseIncome(this.stage, this.round));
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
      if (!paidAtCouncil) player.collectIncome(baseIncome(this.stage, this.round));
      if (this.stage >= XP.perRoundFromStage) player.addRoundXp(XP.perRound);
      player.startRound();
    }
    const refreshing = this.living().filter((p) => !p.shopLocked);
    for (const player of refreshing) player.returnShop();
    for (const player of refreshing) player.rollShop();
    const tier = GIFT_ROUNDS[`${this.stage}-${this.round}`];
    if (tier !== undefined) for (const player of this.living()) player.offerGifts(tier);
  }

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

  private pick(player: Player, option: number): void {
    const council = this.council!;
    this.give(player, council.options[option]!);
    if (council.groups[council.group]!.every((seat) => council.options.some((o) => o.pickedBy === seat))) this.nextCouncilGroup();
  }

  private give(player: Player, option: CouncilOption): void {
    option.pickedBy = player.seat;
    if (option.item !== null) player.items.push(option.item);
    player.gain(option.unitId);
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

  private corruptRing(): void {
    const { ring } = this;
    if (ring.state !== 'held' || ring.bearer === null) return;
    const holder = this.players[ring.holder!]!;
    const place = placeOf(holder, ring.bearer);
    const bearer = place === null ? null : unitAt(holder, place);
    if (bearer !== null && ring.corrupt(UNITS[bearer.unitId].origin === 'hobbit')) holder.remove(bearer.id);
  }

  private equipRing(): void {
    const seat = this.ring.unworn;
    if (seat === null) return;
    const board = this.players[seat]!.board.filter((u) => u !== null);
    if (board.length > 0) this.ring.bear(board[randomInt(this.rng, board.length)]!.id);
  }

  private destroyRing(player: Player): void {
    this.ring.destroy();
    for (const p of this.living()) p.dropItems(isBoundToTheOne);
    this.ringSupply.retireBound();
    player.gold += RING.destroy.gold;
    for (let i = 0; i < RING.destroy.combinedItems; i++) player.items.push(COMBINED_ITEM_IDS[randomInt(this.rng, COMBINED_ITEM_IDS.length)]!);
  }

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
        ...(this.ring.state === 'held' ? { oneRingCorruption: this.ring.corruption } : {}),
        pits: { A: home.pitsStacks, B: away?.pitsStacks ?? 0 },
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
        earned.tongs += loot.tongs;
      }
    }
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

  private heatForges(living: readonly Player[]): void {
    for (const player of living) {
      const levels = traitLevelsOf(teamTraitCounts(player.placements(), player.gifts));
      player.forgeHeat += activeTrait(levels, 'dwarf')?.forgeHeat ?? 0;
      player.pitsStacks += activeTrait(levels, 'isengard')?.pitsStacks ?? 0;
    }
  }

  private eliminate(): void {
    const out = this.knockedOut;
    this.knockedOut = [];
    const left = this.living().length - out.length;
    out.forEach((player, i) => {
      player.placement = left + 1 + i;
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
  if (!isGameSeed(config.seed)) throw new Error(`The seed must be a safe integer or 1 to 64 letters, digits and hyphens, not ${String(config.seed)}.`);
  if (!Number.isInteger(config.players) || config.players < PLAYERS.min || config.players > PLAYERS.max) {
    throw new Error(`A game has ${PLAYERS.min} to ${PLAYERS.max} players, not ${config.players}.`);
  }
}

export function createGame(config: GameConfig): Game {
  return new GameImpl(config);
}
