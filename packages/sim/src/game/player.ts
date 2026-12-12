import type { PlacedUnit } from '../combat/combat.js';
import { COMBINED_ITEM_IDS, combine, isRingOfPower, itemEffects } from '../combat/items.js';
import { INCOME, MERGE_SIZE, PLAYER, SHOP, STREAK_GOLD, XP } from '../data/economy.js';
import { GIFTS, type GiftId, type GiftTier } from '../data/gifts.js';
import { COMPONENTS, type ComponentId, type ItemId, type RingOfPowerId } from '../data/items.js';
import { UNITS, type Cost, type UnitId } from '../data/units.js';
import { BOARD_COLS } from '../hex.js';
import { randomInt, type Rng } from '../rng.js';
import type { Star } from '../types.js';
import { giftBonus, rollGiftOffer } from './gifts.js';
import { TEAM_ROWS, boardPlace, boardSlot, placeOf, unitAt, type BoardPlace, type OwnedUnit, type Place } from './places.js';
import { copiesIn, type Pool } from './pool.js';
import type { Ring } from './ring.js';
import {
  OK,
  addItem,
  checkBuy,
  checkBuyXp,
  checkCombine,
  checkEquip,
  checkGift,
  checkLock,
  checkMove,
  checkRemoveItems,
  checkReroll,
  checkRerollGifts,
  checkSell,
  type ActionResult,
} from './rules.js';

export interface PlayerContext {
  readonly pool: Pool;
  nextUnitId(): number;
  readonly ring?: Ring;
}

export interface GiftRecord {
  readonly gift: GiftId;
  readonly gold: number;
  readonly xp: number;
  readonly rerolls: number;
  readonly items: readonly ItemId[];
  readonly units: readonly UnitId[];
}

type GiftRecordState = { -readonly [K in keyof GiftRecord]: GiftRecord[K] } & { readonly items: ItemId[]; readonly units: UnitId[] };

export interface PlayerView {
  readonly seat: number;
  readonly hp: number;
  readonly gold: number;
  readonly level: number;
  readonly xp: number;
  readonly streak: number;
  readonly bench: readonly (OwnedUnit | null)[];
  readonly board: readonly (OwnedUnit | null)[];
  readonly waiting: readonly UnitId[];
  readonly shop: readonly (UnitId | null)[];
  readonly shopLocked: boolean;
  readonly items: readonly ItemId[];
  readonly tongs: number;
  readonly gifts: readonly GiftId[];
  readonly giftRecords: readonly GiftRecord[];
  readonly giftOffer: readonly GiftId[] | null;
  readonly giftRerolled: boolean;
  readonly freeRerolls: number;
  readonly recentOpponents: readonly number[];
  readonly forgeHeat: number;
  readonly pitsStacks: number;
  readonly placement: number | null;
}

const FILL_ORDER: readonly BoardPlace[] = [3, 2, 1, 0].flatMap((row) =>
  [3, 2, 4, 1, 5, 0, 6].map((col) => ({ col, row })),
);

export function xpForNextLevel(level: number): number | null {
  return XP.toLevel[level + 1] ?? null;
}

export function shopOddsLevel(level: number, gifts: readonly GiftId[]): number {
  return Math.min(level + giftBonus(gifts, 'shopLevels'), PLAYER.maxLevel);
}

export function shopOdds(level: number, gifts: readonly GiftId[]): readonly number[] {
  return SHOP.odds[shopOddsLevel(level, gifts) - 1]!;
}

export function sellPrice(unit: { readonly unitId: UnitId; readonly star: Star }): number {
  return UNITS[unit.unitId].cost * copiesIn(unit.star);
}

export function baseIncome(stage: number, round: number): number {
  return INCOME.base[`${stage}-${round}`] ?? INCOME.standard;
}

export function interestOn(gold: number, gifts: readonly GiftId[]): number {
  return Math.min(INCOME.maxInterest + giftBonus(gifts, 'maxInterest'), Math.floor(gold / INCOME.goldPerInterest));
}

export function streakGold(length: number): number {
  let gold = 0;
  for (const step of STREAK_GOLD) if (length >= step.from) gold = step.gold;
  return gold;
}

export function boardFill(p: Pick<PlayerView, 'bench' | 'board' | 'level'>): OwnedUnit[] {
  const room = p.level - p.board.filter((u) => u !== null).length;
  return room <= 0 ? [] : p.bench.filter((u) => u !== null).slice(0, room);
}

export function ringGold(board: readonly (OwnedUnit | null)[]): number {
  let gold = 0;
  for (const unit of board) {
    if (unit === null) continue;
    for (const { effect, pct } of itemEffects(unit.items, UNITS[unit.unitId].origin)) {
      if (effect.kind === 'goldPerRound') gold += Math.floor((effect.gold * pct) / 100);
    }
  }
  return gold;
}

export class Player implements PlayerView {
  hp: number = PLAYER.startingHp;
  gold = 0;
  level = 1;
  xp = 0;
  streak = 0;
  readonly bench: (OwnedUnit | null)[] = new Array<OwnedUnit | null>(PLAYER.benchSize).fill(null);
  readonly board: (OwnedUnit | null)[] = new Array<OwnedUnit | null>(BOARD_COLS * TEAM_ROWS).fill(null);
  readonly waiting: UnitId[] = [];
  readonly shop: (UnitId | null)[] = new Array<UnitId | null>(SHOP.size).fill(null);
  shopLocked = false;
  readonly items: ItemId[] = [];
  tongs = 0;
  readonly gifts: GiftId[] = [];
  giftOffer: GiftId[] | null = null;
  giftRerolled = false;
  freeRerolls = 0;
  readonly recentOpponents: number[] = [];
  forgeHeat = 0;
  pitsStacks = 0;
  placement: number | null = null;
  private giftTier: GiftTier | null = null;
  private readonly records = new Map<GiftId, GiftRecordState>();
  private freeRerollsUsed = 0;

  constructor(
    readonly seat: number,
    private readonly context: PlayerContext,
    private readonly shopRng: Rng,
    private readonly giftRng: Rng,
  ) {}

  get eliminated(): boolean {
    return this.hp <= 0;
  }

  get giftRecords(): readonly GiftRecord[] {
    return this.gifts.map((gift) => this.recordOf(gift));
  }

  boardCount(): number {
    return this.board.filter((u) => u !== null).length;
  }

  buy(slot: number, fighting = false): ActionResult {
    const check = checkBuy(this, slot, fighting);
    if (!check.ok) return check;
    const unitId = this.shop[slot]!;
    this.gold -= UNITS[unitId].cost;
    this.shop[slot] = null;
    this.gain(unitId, fighting);
    return OK;
  }

  sell(from: Place, fighting = false): ActionResult {
    const check = checkSell(this, from);
    if (!check.ok) return check;
    const unit = unitAt(this, from)!;
    this.setAt(from, null);
    this.release(unit);
    this.gold += sellPrice(unit);
    this.items.push(...unit.items);
    this.context.ring?.unitSold(this.seat, unit.id);
    this.placeWaiting(fighting);
    return OK;
  }

  move(from: Place, to: Place, fighting = false): ActionResult {
    const check = checkMove(this, from, to);
    if (!check.ok) return check;
    const unit = unitAt(this, from)!;
    this.setAt(from, unitAt(this, to));
    this.setAt(to, unit);
    this.placeWaiting(fighting);
    return OK;
  }

  reroll(): ActionResult {
    const check = checkReroll(this);
    if (!check.ok) return check;
    if (this.freeRerolls > 0) {
      this.freeRerolls--;
      this.recordFreeReroll();
    } else this.gold -= SHOP.rerollCost;
    this.returnShop();
    this.rollShop();
    return OK;
  }

  buyXp(): ActionResult {
    const check = checkBuyXp(this);
    if (!check.ok) return check;
    this.gold -= XP.buyCost;
    this.addXp(XP.buyAmount);
    return OK;
  }

  equip(item: number, to: Place): ActionResult {
    const check = checkEquip(this, item, to);
    if (!check.ok) return check;
    const unit = unitAt(this, to)!;
    const items = addItem(unit.items, this.items[item]!)!;
    this.items.splice(item, 1);
    this.setAt(to, { ...unit, items });
    return OK;
  }

  removeItems(from: Place): ActionResult {
    const check = checkRemoveItems(this, from);
    if (!check.ok) return check;
    const unit = unitAt(this, from)!;
    this.items.push(...unit.items);
    this.setAt(from, { ...unit, items: [] });
    this.tongs--;
    return OK;
  }

  combineItems(item: number, other: number): ActionResult {
    const check = checkCombine(this, item, other);
    if (!check.ok) return check;
    this.items[other] = combine(this.items[other] as ComponentId, this.items[item] as ComponentId);
    this.items.splice(item, 1);
    return OK;
  }

  pickGift(option: number): ActionResult {
    const check = checkGift(this, option);
    if (!check.ok) return check;
    const gift = this.giftOffer![option]!;
    this.giftOffer = null;
    this.giftTier = null;
    this.gifts.push(gift);
    this.receive(gift);
    return OK;
  }

  rerollGifts(): ActionResult {
    const check = checkRerollGifts(this);
    if (!check.ok) return check;
    this.giftRerolled = true;
    this.giftOffer = rollGiftOffer(this.giftTier!, new Set([...this.gifts, ...this.giftOffer!]), this.giftRng);
    return OK;
  }

  setLock(locked: boolean): ActionResult {
    const check = checkLock(locked);
    if (!check.ok) return check;
    this.shopLocked = locked;
    return OK;
  }

  gain(unitId: UnitId, fighting = false): void {
    this.waiting.push(unitId);
    this.placeWaiting(fighting);
  }

  placeWaiting(fighting = false): void {
    for (let i = 0; i < this.waiting.length; ) {
      if (this.place(this.waiting[i]!, fighting)) {
        this.waiting.splice(i, 1);
        i = 0;
      } else i++;
    }
  }

  mergeWaiting(): void {
    for (;;) {
      const triple = this.firstTriple();
      if (triple === null) break;
      this.merge(triple.unitId, triple.star, triple.places);
    }
    this.placeWaiting();
  }

  private firstTriple(): { unitId: UnitId; star: Star; places: Place[] } | null {
    for (const star of [1, 2] as const) {
      for (const unit of [...this.board, ...this.bench]) {
        if (unit === null || unit.star !== star) continue;
        const places = this.find(unit.unitId, star);
        if (places.length >= MERGE_SIZE) return { unitId: unit.unitId, star, places: places.slice(0, MERGE_SIZE) };
      }
    }
    return null;
  }

  returnShop(): void {
    this.shop.forEach((unitId, slot) => {
      if (unitId !== null) this.context.pool.put(unitId);
      this.shop[slot] = null;
    });
  }

  rollShop(): void {
    const level = shopOddsLevel(this.level, this.gifts);
    for (let slot = 0; slot < SHOP.size; slot++) this.shop[slot] = this.context.pool.rollShopSlot(level, this.shopRng);
  }

  offerGifts(tier: GiftTier): void {
    this.giftTier = tier;
    this.giftRerolled = false;
    this.giftOffer = rollGiftOffer(tier, new Set(this.gifts), this.giftRng);
  }

  autoPickGift(): void {
    if (this.giftOffer !== null && this.giftOffer.length > 0) this.pickGift(randomInt(this.giftRng, this.giftOffer.length));
  }

  startRound(): void {
    this.freeRerolls = giftBonus(this.gifts, 'freeRerollsPerRound');
    this.freeRerollsUsed = 0;
  }

  giftXp(): number {
    return giftBonus(this.gifts, 'xpPerRound');
  }

  addRoundXp(amount: number): void {
    if (this.gainsXp()) {
      for (const gift of this.gifts) this.recordOf(gift).xp += GIFTS[gift].economy?.xpPerRound ?? 0;
    }
    this.addXp(amount + this.giftXp());
  }

  fillBoard(): void {
    for (const unit of boardFill(this)) {
      const place = FILL_ORDER.find((p) => unitAt(this, p) === null)!;
      this.bench[this.bench.indexOf(unit)] = null;
      this.setAt(place, unit);
    }
    this.placeWaiting();
  }

  collectIncome(base: number): void {
    const interest = interestOn(this.gold, this.gifts);
    this.gifts.forEach((gift, i) => {
      if ((GIFTS[gift].economy?.maxInterest ?? 0) === 0) return;
      this.recordOf(gift).gold += interest - interestOn(this.gold, this.gifts.filter((_, j) => j !== i));
    });
    this.gold += interest + base;
  }

  recordPvp(won: boolean): { readonly win: number; readonly streak: number } {
    if (won) this.streak = this.streak > 0 ? this.streak + 1 : 1;
    else this.streak = this.streak < 0 ? this.streak - 1 : -1;
    return { win: won ? INCOME.pvpWin : 0, streak: streakGold(Math.abs(this.streak)) };
  }

  reachLevel(level: number): void {
    if (this.level < level) this.level = level;
  }

  addXp(amount: number): void {
    if (!this.gainsXp()) return;
    this.xp += amount;
    for (let need = xpForNextLevel(this.level); need !== null && this.xp >= need; need = xpForNextLevel(this.level)) {
      this.xp -= need;
      this.level++;
    }
    if (this.level >= PLAYER.maxLevel) this.xp = 0;
  }

  placements(): PlacedUnit[] {
    const placed: PlacedUnit[] = [];
    const ring = this.context.ring;
    this.board.forEach((unit, i) => {
      if (unit === null) return;
      const place = { unitId: unit.unitId, star: unit.star, ...boardPlace(i), items: [...unit.items] };
      placed.push(ring?.isBorneBy(this.seat, unit.id) === true ? { ...place, ring: ring.corruption } : place);
    });
    return placed;
  }

  firstOwned(unitId: UnitId): OwnedUnit | null {
    return [...this.board, ...this.bench].find((u) => u?.unitId === unitId) ?? null;
  }

  firstOnBoard(unitId: UnitId): OwnedUnit | null {
    for (const place of FILL_ORDER) {
      const unit = unitAt(this, place);
      if (unit?.unitId === unitId) return unit;
    }
    return null;
  }

  ringsOfPower(): RingOfPowerId[] {
    const units = [...this.board, ...this.bench].filter((u) => u !== null);
    return [...this.items, ...units.flatMap((u) => u.items)].filter(isRingOfPower);
  }

  dropItems(drop: (item: ItemId) => boolean): void {
    const kept = this.items.filter((item) => !drop(item));
    this.items.splice(0, this.items.length, ...kept);
    for (const units of [this.bench, this.board]) {
      units.forEach((unit, i) => {
        if (unit !== null && unit.items.some(drop)) units[i] = { ...unit, items: unit.items.filter((item) => !drop(item)) };
      });
    }
  }

  ringGold(): number {
    return ringGold(this.board);
  }

  remove(id: number): void {
    const place = placeOf(this, id);
    if (place === null) return;
    const unit = unitAt(this, place)!;
    this.setAt(place, null);
    this.release(unit);
    this.items.push(...unit.items);
    this.placeWaiting();
  }

  returnEverything(): void {
    for (const units of [this.bench, this.board]) {
      units.forEach((unit, i) => {
        if (unit !== null) this.release(unit);
        units[i] = null;
      });
    }
    for (const unitId of this.waiting) this.context.pool.put(unitId);
    this.waiting.length = 0;
    this.returnShop();
    this.items.length = 0;
    this.tongs = 0;
    this.gifts.length = 0;
    this.records.clear();
    this.giftOffer = null;
    this.giftTier = null;
  }

  private gainsXp(): boolean {
    return this.level >= XP.buyFromLevel && this.level < PLAYER.maxLevel;
  }

  private recordOf(gift: GiftId): GiftRecordState {
    let record = this.records.get(gift);
    if (record === undefined) {
      record = { gift, gold: 0, xp: 0, rerolls: 0, items: [], units: [] };
      this.records.set(gift, record);
    }
    return record;
  }

  private recordFreeReroll(): void {
    let used = this.freeRerollsUsed++;
    for (const gift of this.gifts) {
      const given = GIFTS[gift].economy?.freeRerollsPerRound ?? 0;
      if (used < given) {
        const record = this.recordOf(gift);
        record.rerolls++;
        record.gold += SHOP.rerollCost;
        return;
      }
      used -= given;
    }
  }

  private receive(gift: GiftId): void {
    const economy = GIFTS[gift].economy;
    if (economy === undefined) return;
    const record = this.recordOf(gift);
    const gold = economy.gold ?? 0;
    this.gold += gold;
    record.gold += gold;
    const draw = (item: ItemId) => {
      this.items.push(item);
      record.items.push(item);
    };
    for (let i = 0; i < (economy.components ?? 0); i++) draw(COMPONENTS[randomInt(this.giftRng, COMPONENTS.length)]!);
    for (let i = 0; i < (economy.combinedItems ?? 0); i++) draw(COMBINED_ITEM_IDS[randomInt(this.giftRng, COMBINED_ITEM_IDS.length)]!);
    for (let i = 0; i < (economy.units?.count ?? 0); i++) {
      const unitId = this.gainFromPool(economy.units!.cost);
      if (unitId !== null) record.units.push(unitId);
    }
  }

  private gainFromPool(cost: Cost): UnitId | null {
    const { pool } = this.context;
    for (let c = cost; c >= 1; c--) {
      if (pool.countOfCost(c as Cost) === 0) continue;
      const unitId = pool.takeOfCost(c as Cost, this.giftRng);
      this.gain(unitId);
      return unitId;
    }
    return null;
  }

  private place(unitId: UnitId, fighting: boolean): boolean {
    const pair = this.find(unitId, 1, fighting);
    if (pair.length >= 2) {
      this.merge(unitId, 1, pair.slice(0, 2), fighting);
      return true;
    }
    const free = this.bench.indexOf(null);
    if (free < 0) return false;
    this.bench[free] = { id: this.context.nextUnitId(), unitId, star: 1, items: [] };
    return true;
  }

  private setAt(place: Place, unit: OwnedUnit | null): void {
    if ('bench' in place) this.bench[place.bench] = unit;
    else this.board[boardSlot(place)] = unit;
  }

  private release(unit: OwnedUnit): void {
    this.context.pool.put(unit.unitId, copiesIn(unit.star));
  }

  private find(unitId: UnitId, star: Star, benchOnly = false): Place[] {
    const places: Place[] = [];
    if (!benchOnly) {
      this.board.forEach((u, i) => {
        if (u?.unitId === unitId && u.star === star) places.push(boardPlace(i));
      });
    }
    this.bench.forEach((u, i) => {
      if (u?.unitId === unitId && u.star === star) places.push({ bench: i });
    });
    return places;
  }

  private merge(unitId: UnitId, star: Star, places: readonly Place[], benchOnly = false): void {
    const [keep, ...others] = places;
    const kept = unitAt(this, keep!)!;
    let items: readonly ItemId[] = kept.items;
    for (const place of others) {
      this.context.ring?.unitsMerged(this.seat, unitAt(this, place)!.id, kept.id);
      for (const item of unitAt(this, place)!.items) {
        const next = addItem(items, item);
        if (next === null) this.items.push(item);
        else items = next;
      }
      this.setAt(place, null);
    }
    const merged = (star + 1) as Star;
    this.setAt(keep!, { id: kept.id, unitId, star: merged, items });
    const same = this.find(unitId, merged, benchOnly);
    if (merged < 3 && same.length >= MERGE_SIZE) this.merge(unitId, merged, same.slice(0, MERGE_SIZE), benchOnly);
  }
}
