import { combine, isComponent, isRingOfPower } from '../combat/items.js';
import { PLAYER, SHOP, XP } from '../data/economy.js';
import { MAX_ITEMS, type ComponentId, type ItemId } from '../data/items.js';
import { RING } from '../data/ring.js';
import type { RoundType } from '../data/rounds.js';
import { UNITS, type UnitId } from '../data/units.js';
import type { Action, CouncilState, Phase } from './game.js';
import { isIndex, isPlace, ownedUnits, unitAt, type Place } from './places.js';
import type { PlayerView } from './player.js';
import type { RingView } from './ring.js';

export type ActionResult = { readonly ok: true } | { readonly ok: false; readonly reason: string };

export const OK: ActionResult = { ok: true };

export const BENCH_FULL = 'The bench is full.';

export function fail(reason: string): ActionResult {
  return { ok: false, reason };
}

export interface ActionContext {
  readonly type: RoundType;
  readonly phase: Phase;
  readonly council: CouncilState | null;
  readonly ring: RingView;
}

export function checkAction(player: PlayerView, context: ActionContext, action: Action): ActionResult {
  if (player.placement !== null) return fail('That player is out of the game.');
  if (typeof action !== 'object' || action === null) return fail('Unknown action.');
  if (action.type === 'pick') return checkPick(player, context, action.option);
  if (context.phase === 'fight') return checkDuringFights(player, action);
  if (context.phase !== 'planning') return fail('Units can only be bought and moved during planning.');
  switch (action.type) {
    case 'buy':
      return checkBuy(player, action.slot);
    case 'sell':
      return checkSell(player, action.from);
    case 'move':
      return checkMove(player, action.from, action.to);
    case 'reroll':
      return checkReroll(player);
    case 'buyXp':
      return checkBuyXp(player);
    case 'lock':
      return checkLock(action.locked);
    case 'equip':
      return checkEquip(player, action.item, action.to);
    case 'combine':
      return checkCombine(player, action.item, action.with);
    case 'removeItems':
      return checkRemoveItems(player, action.from);
    case 'gift':
      return checkGift(player, action.option);
    case 'rerollGifts':
      return checkRerollGifts(player);
    case 'ring':
      return checkGiveRing(player, context.ring, action.to);
    case 'destroyRing':
      return checkDestroyRing(player, context.ring);
    default:
      return fail('Unknown action.');
  }
}

function checkDuringFights(player: PlayerView, action: Action): ActionResult {
  switch (action.type) {
    case 'buy':
      return checkBuy(player, action.slot, true);
    case 'sell':
      return onBench(action.from) ?? checkSell(player, action.from);
    case 'move':
      return onBench(action.from) ?? onBench(action.to) ?? checkMove(player, action.from, action.to);
    case 'reroll':
      return checkReroll(player);
    case 'buyXp':
      return checkBuyXp(player);
    case 'lock':
      return checkLock(action.locked);
    case 'equip':
      return onBench(action.to) ?? checkEquip(player, action.item, action.to);
    case 'combine':
      return checkCombine(player, action.item, action.with);
    case 'removeItems':
      return onBench(action.from) ?? checkRemoveItems(player, action.from);
    case 'gift':
    case 'rerollGifts':
    case 'ring':
    case 'destroyRing':
      return fail('Wait for the fights to finish.');
    default:
      return fail('Unknown action.');
  }
}

function onBench(place: Place): ActionResult | null {
  if (!isPlace(place)) return fail('There is no such place.');
  return 'bench' in place ? null : fail('Units on the board are fighting.');
}

export function checkPick(player: PlayerView, { phase, council }: ActionContext, option: number): ActionResult {
  if (phase !== 'council' || council === null) return fail('There is no Council now.');
  if (!council.groups[council.group]!.includes(player.seat)) return fail("It isn't your turn to pick.");
  if (council.options.some((o) => o.pickedBy === player.seat)) return fail('You have already picked.');
  const chosen = Number.isInteger(option) ? council.options[option] : undefined;
  if (chosen === undefined) return fail('There is no such option.');
  if (chosen.pickedBy !== null) return fail('That option has been taken.');
  return OK;
}

export function completesMerge(player: PlayerView, unitId: UnitId, fighting: boolean): boolean {
  const copies = fighting ? player.bench.filter((u) => u !== null) : ownedUnits(player).map(({ unit }) => unit);
  return copies.filter((u) => u.unitId === unitId && u.star === 1).length >= 2;
}

export function checkBuy(player: PlayerView, slot: number, fighting = false): ActionResult {
  if (!isIndex(slot, SHOP.size)) return fail('There is no such shop slot.');
  const unitId = player.shop[slot];
  if (unitId === null || unitId === undefined) return fail('That shop slot is empty.');
  if (player.gold < UNITS[unitId].cost) return fail('Not enough gold.');
  if (!player.bench.includes(null) && !completesMerge(player, unitId, fighting)) return fail(BENCH_FULL);
  return OK;
}

export function checkSell(player: PlayerView, from: Place): ActionResult {
  if (!isPlace(from)) return fail('There is no such place.');
  if (unitAt(player, from) === null) return fail('There is no unit there.');
  return OK;
}

export function checkMove(player: PlayerView, from: Place, to: Place): ActionResult {
  if (!isPlace(from) || !isPlace(to)) return fail('There is no such place.');
  if (unitAt(player, from) === null) return fail('There is no unit there.');
  const fielded = player.board.filter((u) => u !== null).length;
  if (unitAt(player, to) === null && 'bench' in from && !('bench' in to) && fielded >= player.level) {
    return fail('The board is full for this level.');
  }
  return OK;
}

export function checkReroll(player: PlayerView): ActionResult {
  return player.freeRerolls > 0 || player.gold >= SHOP.rerollCost ? OK : fail('Not enough gold.');
}

export function checkBuyXp(player: PlayerView): ActionResult {
  if (player.level < XP.buyFromLevel) return fail(`XP can be bought from level ${XP.buyFromLevel}.`);
  if (player.level >= PLAYER.maxLevel) return fail('Already at the top level.');
  if (player.gold < XP.buyCost) return fail('Not enough gold.');
  return OK;
}

export function checkLock(locked: unknown): ActionResult {
  return typeof locked === 'boolean' ? OK : fail('The lock must be on or off.');
}

export function checkEquip(player: PlayerView, item: number, to: Place): ActionResult {
  if (!isIndex(item, player.items.length)) return fail('There is no such item.');
  if (!isPlace(to)) return fail('There is no such place.');
  const unit = unitAt(player, to);
  if (unit === null) return fail('There is no unit there.');
  const given = player.items[item]!;
  if (isRingOfPower(given) && unit.items.some(isRingOfPower)) return fail('A unit can wear only one Ring of Power.');
  if (addItem(unit.items, given) === null) return fail(`A unit can hold at most ${MAX_ITEMS} items.`);
  return OK;
}

export function checkCombine(player: PlayerView, item: number, other: number): ActionResult {
  if (!isIndex(item, player.items.length) || !isIndex(other, player.items.length)) return fail('There is no such item.');
  if (item === other) return fail("An item can't combine with itself.");
  if (!isComponent(player.items[item]!) || !isComponent(player.items[other]!)) return fail('Only two components combine.');
  return OK;
}

export function checkRemoveItems(player: PlayerView, from: Place): ActionResult {
  if (player.tongs < 1) return fail("You have no Smith's Tongs.");
  if (!isPlace(from)) return fail('There is no such place.');
  const unit = unitAt(player, from);
  if (unit === null) return fail('There is no unit there.');
  if (unit.items.length === 0) return fail('That unit holds no items.');
  return OK;
}

export function checkGift(player: PlayerView, option: number): ActionResult {
  const offer = player.giftOffer;
  if (offer === null) return fail('There is no Gift to pick.');
  if ((Number.isInteger(option) ? offer[option] : undefined) === undefined) return fail('There is no such Gift.');
  return OK;
}

export function checkRerollGifts(player: PlayerView): ActionResult {
  if (player.giftOffer === null) return fail('There is no Gift to reroll.');
  if (player.giftRerolled) return fail('This offer has been rerolled already.');
  return OK;
}

export function checkGiveRing(player: PlayerView, ring: RingView, to: Place): ActionResult {
  if (ring.state !== 'held' || ring.holder !== player.seat) return fail("You don't hold the One Ring.");
  if (!isPlace(to)) return fail('There is no such place.');
  if (unitAt(player, to) === null) return fail('There is no unit there.');
  return OK;
}

export function checkDestroyRing(player: PlayerView, ring: RingView): ActionResult {
  if (ring.state !== 'held' || ring.holder !== player.seat) return fail("You don't hold the One Ring.");
  const bearer = ownedUnits(player).find(({ unit }) => unit.id === ring.bearer)?.unit;
  if (bearer === undefined || UNITS[bearer.unitId].origin !== 'hobbit') return fail('Only a Hobbit can carry the Ring to Mount Doom.');
  if (ring.hobbitFights < RING.destroy.hobbitFights) return fail(`Hobbits must carry the Ring through ${RING.destroy.hobbitFights} fights first.`);
  return OK;
}

export function addItem(held: readonly ItemId[], item: ItemId): ItemId[] | null {
  if (isRingOfPower(item) && held.some(isRingOfPower)) return null;
  const lone = held.findIndex(isComponent);
  if (isComponent(item) && lone >= 0) {
    const items = [...held];
    items[lone] = combine(held[lone] as ComponentId, item);
    return items;
  }
  return held.length < MAX_ITEMS ? [...held, item] : null;
}
