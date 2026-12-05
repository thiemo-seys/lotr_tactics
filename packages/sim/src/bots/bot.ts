// A bot that plays one seat through the same actions as a person (docs/game-spec.md section 11).

import { isBoundToTheOne, isRingOfPower } from '../combat/items.js';
import { BOT, type BotTuning, type ItemRole } from '../data/bots.js';
import { SHOP, XP } from '../data/economy.js';
import { GIFTS, type GiftId } from '../data/gifts.js';
import { ITEMS, type ItemId } from '../data/items.js';
import { TEMPLATES, type TemplateId } from '../data/templates.js';
import { TRAITS, type TraitId } from '../data/traits.js';
import { UNITS, type UnitId } from '../data/units.js';
import type { Game } from '../game/game.js';
import { TEAM_ROWS, ownedUnits, placeOf, samePlace, unitAt, type BoardPlace, type OwnedUnit, type Place } from '../game/places.js';
import type { PlayerView } from '../game/player.js';
import { copiesIn } from '../game/pool.js';
import { addItem, checkAction } from '../game/rules.js';
import { createRng, deriveSeed } from '../rng.js';

/** Bots' random streams start here (game-spec.md section 4). */
const BOT_STREAM = 100;

const TRAIT_IDS = Object.keys(TRAITS) as TraitId[];

/**
 * The row each stat template prefers, in the player's perspective: 3 is the front. Tanks and
 * Bruisers at the front, Fighters and Skirmishers behind them, and the templates with Range 3 or 4
 * at the back (section 11).
 */
const PREFERRED_ROW: Readonly<Record<TemplateId, number>> = {
  tank: 3,
  bruiser: 3,
  fighter: 2,
  skirmisher: 2,
  archer: 0,
  caster: 0,
  support: 0,
};

/** A unit the bot owns, with where it is. */
type Placed = { unit: OwnedUnit; place: Place };

/** The templates that aren't an attacker's: a bot's attacker is on none of them (section 11, Items). */
const NOT_ATTACKERS: ReadonlySet<TemplateId> = new Set(['tank', 'caster', 'support']);

/** Columns from the middle out. */
const COLUMN_ORDER = [3, 2, 4, 1, 5, 0, 6];

function traitsOf(unitId: UnitId): TraitId[] {
  const def = UNITS[unitId];
  return [def.origin, ...def.classes];
}

/** The role of an item: its own for a component or a Ring of Power, its first component's for a combined item. */
function itemRole(item: ItemId, tuning: BotTuning): ItemRole {
  const recipe = ITEMS[item].recipe;
  return tuning.itemRoles[recipe === null ? (item as keyof BotTuning['itemRoles']) : recipe[0]];
}

/** Whether a unit is of an item's kin: a Ring of Power is stronger on it (section 9.12). */
function isKin(item: ItemId, unit: OwnedUnit): boolean {
  return ITEMS[item].ringOfPower?.kin?.origins.includes(UNITS[unit.unitId].origin) === true;
}

function templateOf(unit: OwnedUnit): TemplateId {
  return UNITS[unit.unitId].template;
}

function isAttacker(unit: OwnedUnit): boolean {
  return !NOT_ATTACKERS.has(templateOf(unit));
}

function isCaster(unit: OwnedUnit): boolean {
  return templateOf(unit) === 'caster' || templateOf(unit) === 'support';
}

export class Bot {
  /** A seeded liking for each trait, so bots in one lobby play different comps. */
  private readonly taste: ReadonlyMap<TraitId, number>;
  focus: TraitId[] = [];
  private focusStage = 0;

  constructor(
    readonly seat: number,
    seed: number,
    /** The numbers it plays by: `BOT`, unless a balance run compares other numbers. */
    private readonly tuning: BotTuning = BOT,
  ) {
    const rng = createRng(deriveSeed(seed, BOT_STREAM + seat));
    this.taste = new Map(TRAIT_IDS.map((trait) => [trait, rng() * this.tuning.tasteWeight]));
  }

  /** Plays one planning phase. */
  plan(game: Game): void {
    if (game.state.phase !== 'planning' || this.me(game).placement !== null) return;
    this.chooseFocus(game);
    this.chooseGift(game);
    this.level(game);
    this.buy(game);
    if (this.shouldRoll(game)) {
      for (let i = 0; i < this.tuning.maxRerollsPerRound && this.me(game).gold - SHOP.rerollCost >= this.rollFloor(game); i++) {
        if (!game.act(this.seat, { type: 'reroll' }).ok) break;
        this.buy(game);
      }
    }
    this.tidyBench(game);
    this.arrange(game);
    this.useTongs(game);
    this.equip(game);
    this.bearRing(game);
  }

  /** Picks a Council option if it is this bot's turn: the one it wants most, the first if tied. */
  pick(game: Game): void {
    const council = game.state.council;
    if (council === null || !council.groups[council.group]!.includes(this.seat)) return;
    if (council.options.some((o) => o.pickedBy === this.seat)) return;
    const me = this.me(game);
    let best = -1;
    let bestScore = -Infinity;
    council.options.forEach((option, i) => {
      const ring = me.hp <= this.tuning.ringTakeBelowHp ? this.tuning.want.merge + 1 : -Infinity;
      const ringOfPower = option.item !== null && isRingOfPower(option.item) ? this.tuning.ringOfPowerWant : 0;
      const score = option.pickedBy !== null ? -Infinity : option.ring ? ring : this.want(me, option.unitId) + ringOfPower;
      if (score > bestScore) {
        best = i;
        bestScore = score;
      }
    });
    if (best >= 0) game.act(this.seat, { type: 'pick', option: best });
  }

  /** Picks from a Gift offer, rerolling once if nothing on it is good enough (section 11). */
  private chooseGift(game: Game): void {
    const best = () => {
      const offer = this.me(game).giftOffer ?? [];
      const scores = offer.map((gift) => this.giftScore(game, gift));
      const top = Math.max(...scores);
      return { option: scores.indexOf(top), score: top };
    };
    if (this.me(game).giftOffer === null) return;
    if (best().score < this.tuning.gifts.rerollBelow && !this.me(game).giftRerolled) game.act(this.seat, { type: 'rerollGifts' });
    const { option } = best();
    if (option >= 0) game.act(this.seat, { type: 'gift', option });
  }

  private giftScore(game: Game, gift: GiftId): number {
    const { combat } = GIFTS[gift];
    if (combat?.crest !== undefined) return this.focus.includes(combat.crest) ? this.tuning.gifts.focusCrest : this.tuning.gifts.otherCrest;
    if (combat !== undefined) return this.tuning.gifts.combat;
    return this.tuning.gifts.economy + (this.me(game).hp >= this.tuning.gifts.greedHp ? this.tuning.gifts.greedBonus : 0);
  }

  private me(game: Game): PlayerView {
    return game.state.players[this.seat]!;
  }

  private goldFloor(game: Game): number {
    if (this.me(game).hp < this.tuning.panicHp) return 0;
    return this.tuning.goldFloor[Math.min(game.state.stage, this.tuning.goldFloor.length) - 1]!;
  }

  private rollFloor(game: Game): number {
    return this.me(game).hp < this.tuning.panicHp ? 0 : this.tuning.rollFloor;
  }

  private targetLevel(game: Game): number {
    const { stage, round } = game.state;
    let level = 1;
    for (const target of this.tuning.levelTargets) if (stage > target.stage || (stage === target.stage && round >= target.round)) level = target.level;
    return level;
  }

  private shouldRoll(game: Game): boolean {
    const me = this.me(game);
    if (me.hp < this.tuning.panicHp && game.state.stage >= 2) return true;
    return game.state.stage >= this.tuning.rollFromStage && me.level >= this.targetLevel(game);
  }

  /** Picks the traits to build around: those with the most units owned, plus taste. */
  private chooseFocus(game: Game): void {
    const { stage } = game.state;
    if (stage < this.tuning.focusFromStage || stage === this.focusStage) return;
    this.focusStage = stage;
    const ids = new Set(ownedUnits(this.me(game)).map((o) => o.unit.unitId));
    const score = new Map(TRAIT_IDS.map((trait) => [trait, this.taste.get(trait)!]));
    for (const id of ids) for (const trait of traitsOf(id)) score.set(trait, score.get(trait)! + 1);
    this.focus = [...TRAIT_IDS].sort((a, b) => score.get(b)! - score.get(a)!).slice(0, this.tuning.focusTraits);
  }

  private level(game: Game): void {
    while (this.me(game).level < this.targetLevel(game) && this.me(game).gold >= XP.buyCost) {
      if (!game.act(this.seat, { type: 'buyXp' }).ok) return;
    }
  }

  /** How much the bot wants another copy of a unit. */
  private want(me: PlayerView, unitId: UnitId): number {
    const copies = ownedUnits(me).filter((o) => o.unit.unitId === unitId);
    if (copies.filter((o) => o.unit.star === 1).length >= 2) return this.tuning.want.merge;
    let score = UNITS[unitId].cost * this.tuning.want.perCost;
    if (copies.some((o) => o.unit.star < 3)) score += this.tuning.want.copy;
    for (const trait of traitsOf(unitId)) if (this.focus.includes(trait)) score += this.tuning.want.focusTrait;
    return score;
  }

  /** How much the bot wants to keep a unit it owns. */
  private worth(me: PlayerView, unit: OwnedUnit): number {
    let score = UNITS[unit.unitId].cost * copiesIn(unit.star) * this.tuning.want.perCost;
    const twin = ownedUnits(me).some((o) => o.unit !== unit && o.unit.unitId === unit.unitId && o.unit.star === unit.star);
    if (twin) score += this.tuning.want.copy;
    for (const trait of traitsOf(unit.unitId)) if (this.focus.includes(trait)) score += this.tuning.want.focusTrait;
    return score;
  }

  private buy(game: Game): void {
    for (let slot = 0; slot < SHOP.size; slot++) {
      const me = this.me(game);
      const unitId = me.shop[slot];
      if (unitId === null || unitId === undefined) continue;
      const cost = UNITS[unitId].cost;
      const score = this.want(me, unitId);
      const merges = score >= this.tuning.want.merge;
      const needed = ownedUnits(me).length < me.level;
      const affordable = me.gold >= cost && (merges || needed || me.gold - cost >= this.goldFloor(game));
      if (!affordable || (score < this.tuning.buyThreshold && !needed)) continue;
      if (!merges && !me.bench.includes(null) && !this.sellWorst(game, score)) continue;
      game.act(this.seat, { type: 'buy', slot });
    }
  }

  /** Sells the least useful bench unit if it is worth less than `than`. */
  private sellWorst(game: Game, than: number): boolean {
    const me = this.me(game);
    let worst = -1;
    let worstWorth = than;
    for (let bench = 0; bench < me.bench.length; bench++) {
      const unit = me.bench[bench];
      if (unit === null || unit === undefined) continue;
      const worth = this.worth(me, unit);
      if (worth < worstWorth) {
        worst = bench;
        worstWorth = worth;
      }
    }
    return worst >= 0 && game.act(this.seat, { type: 'sell', from: { bench: worst } }).ok;
  }

  private tidyBench(game: Game): void {
    while (this.me(game).bench.filter((u) => u === null).length < this.tuning.freeBenchSlots) {
      if (!this.sellWorst(game, this.tuning.want.copy)) return;
    }
  }

  /** Puts the strongest units on the board and lines them up by template and Range (section 11). */
  private arrange(game: Game): void {
    const me = this.me(game);
    const chosen = ownedUnits(me)
      .map((o) => o.unit)
      .sort((a, b) => this.strength(me, b) - this.strength(me, a))
      .slice(0, me.level);
    const chosenIds = new Set(chosen.map((u) => u.id));

    // Swap unchosen board units with chosen bench units, then fill free places.
    for (const { unit, place } of ownedUnits(me)) {
      if ('bench' in place || chosenIds.has(unit.id)) continue;
      const waiting = ownedUnits(this.me(game)).find((o) => 'bench' in o.place && chosenIds.has(o.unit.id));
      if (waiting !== undefined) game.act(this.seat, { type: 'move', from: waiting.place, to: place });
    }
    const targets = layout(chosen);
    for (const unit of chosen) {
      const from = placeOf(this.me(game), unit.id)!;
      const to = targets.get(unit.id)!;
      if (!samePlace(from, to)) game.act(this.seat, { type: 'move', from, to });
    }
  }

  /**
   * Destroys the One Ring as soon as it can, unless that would cost it a ring of the Three or the
   * Nine, and otherwise keeps it on a board unit: a Hobbit if it has one, else its attacker
   * (section 11).
   */
  private bearRing(game: Game): void {
    const { ring } = game.state;
    if (ring.state !== 'held' || ring.holder !== this.seat) return;
    const me = this.me(game);
    const bound = ownedUnits(me)
      .flatMap((o) => o.unit.items)
      .concat(me.items)
      .some(isBoundToTheOne);
    if (!bound && game.act(this.seat, { type: 'destroyRing' }).ok) return;
    const board = ownedUnits(me)
      .filter((o) => !('bench' in o.place))
      .sort((a, b) => this.strength(me, b.unit) - this.strength(me, a.unit));
    if (board.some((o) => o.unit.id === ring.bearer)) return;
    const holder =
      board.find((o) => UNITS[o.unit.unitId].origin === 'hobbit') ??
      board.find((o) => isAttacker(o.unit)) ??
      board[0];
    if (holder !== undefined) game.act(this.seat, { type: 'ring', to: holder.place });
  }

  /** How strong a unit is, for choosing the board and item holders. Ties go to the older unit. */
  private strength(me: PlayerView, unit: OwnedUnit): number {
    return this.worth(me, unit) * 10 - unit.id / 1e6;
  }

  /** Its board units, strongest first, and which of them is its attacker, caster and tank (section 11, Items). */
  private holders(me: PlayerView): { board: Placed[]; holders: Record<ItemRole, Placed | undefined> } {
    const board = ownedUnits(me)
      .filter((o) => !('bench' in o.place))
      .sort((a, b) => this.strength(me, b.unit) - this.strength(me, a.unit));
    const attacker = board.find((o) => isAttacker(o.unit));
    const holders = {
      attacker,
      caster: board.find((o) => isCaster(o.unit)) ?? attacker,
      tank: board.find((o) => templateOf(o.unit) === 'tank') ?? board.find((o) => 'row' in o.place && o.place.row === TEAM_ROWS - 1),
    };
    return { board, holders };
  }

  /** The units an item goes to first, in order: board units of its kin, then its role's holder. */
  private preferredFor(item: ItemId, board: readonly Placed[], holders: Record<ItemRole, Placed | undefined>): Placed[] {
    const preferred = holders[itemRole(item, this.tuning)];
    return [...board.filter((o) => isKin(item, o.unit)), ...(preferred === undefined ? [] : [preferred])];
  }

  /**
   * Uses one Smith's Tongs, if it has any, on the first unit holding at least `tongsMinItems`
   * items that they no longer suit (section 11): any on the bench, or one on the board that its
   * first item would now go past, to a unit of the ring's kin or the role's holder that can take
   * it. Board units first, then the bench, each in order. At most one a round.
   */
  private useTongs(game: Game): void {
    const me = this.me(game);
    if (me.tongs < 1) return;
    const { board, holders } = this.holders(me);
    const misplaced = ({ unit, place }: Placed): boolean => {
      if ('bench' in place) return true;
      const first = unit.items[0]!;
      const goesTo = this.preferredFor(first, board, holders).find((o) => o.unit === unit || addItem(o.unit.items, first) !== null);
      return goesTo !== undefined && goesTo.unit !== unit;
    };
    const target = ownedUnits(me).find(
      (o) =>
        o.unit.items.length >= this.tuning.tongsMinItems &&
        checkAction(me, game.state, { type: 'removeItems', from: o.place }).ok &&
        misplaced(o),
    );
    if (target !== undefined) game.act(this.seat, { type: 'removeItems', from: target.place });
  }

  /**
   * Gives each of its items, in order, to a board unit by the item's role (section 11): the
   * attacker, caster or tank, or else the strongest board unit that can take it.
   */
  private equip(game: Game): void {
    const { board, holders } = this.holders(this.me(game));
    if (board.length === 0) return;
    for (let i = 0; i < this.me(game).items.length; ) {
      const item = this.me(game).items[i]!;
      // Units get new items as this goes, so look at each one as it is now.
      const holder = [...this.preferredFor(item, board, holders), ...board].find(
        (o) => addItem(unitAt(this.me(game), o.place)!.items, item) !== null,
      );
      // A given item leaves the list, so the next one takes its index.
      if (holder === undefined || !game.act(this.seat, { type: 'equip', item: i, to: holder.place }).ok) i++;
    }
  }
}

/** Board places for units: each template in its preferred row, from the middle out, spilling to the nearest row. */
function layout(units: readonly OwnedUnit[]): Map<number, BoardPlace> {
  const taken = new Set<string>();
  const places = new Map<number, BoardPlace>();
  const byRow = [...units].sort((a, b) => preferredRow(b) - preferredRow(a));
  for (const unit of byRow) {
    const preferred = preferredRow(unit);
    const rows = [0, 1, 2, 3].sort((a, b) => Math.abs(a - preferred) - Math.abs(b - preferred) || b - a);
    search: for (const row of rows) {
      for (const col of COLUMN_ORDER) {
        const key = `${col},${row}`;
        if (taken.has(key)) continue;
        taken.add(key);
        places.set(unit.id, { col, row });
        break search;
      }
    }
  }
  return places;
}

/** A unit's preferred row by its template; a unit with its own Range of 3 or more goes to the back. */
function preferredRow(unit: OwnedUnit): number {
  const def = UNITS[unit.unitId];
  const range = def.range ?? TEMPLATES[def.template].range;
  return range >= 3 ? 0 : Math.min(TEAM_ROWS - 1, PREFERRED_ROW[def.template]);
}
