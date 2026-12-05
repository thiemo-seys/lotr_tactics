// A Gift's reward arriving (docs/game-spec.md section 12, Gifts, The reward arriving): when the
// person picks a Gift that gives something at once, automatic picks included, what its record says it
// gave (section 9.10, Records) flies from the picked card to where it went: coins to the gold tile,
// each item to its chip in the item tray, each unit to its bench slot, or, waiting for room, to the
// bench's right end. No Three.js or DOM, so it can be tested; ui/rewards.ts draws the flights.

import { GIFTS, ownedUnits, type GiftId, type GiftTier, type ItemId, type Place, type PlayerView, type UnitId } from '@lotr-tactics/sim';

/**
 * The reward's timing, in seconds: the card folds into a spark over `fold`, then each flight takes
 * `flight`, each starting `stagger` after the one before, and what lands pulses over `pulse`.
 */
export const REWARD = { fold: 0.3, flight: 0.6, stagger: 0.12, pulse: 0.5 } as const;

/** What one flight carries, and where it lands. */
export type RewardFlight =
  | { readonly kind: 'gold'; readonly amount: number }
  /** An item, to its chip in the tray: the index of the item among the person's items. */
  | { readonly kind: 'item'; readonly item: ItemId; readonly index: number }
  /** A unit, to where it went: its place, or null while it waits for room, to the bench's right end. */
  | { readonly kind: 'unit'; readonly unitId: UnitId; readonly place: Place | null };

/** A Gift the person just picked, and what flies from it. */
export interface GiftReward {
  readonly gift: GiftId;
  readonly tier: GiftTier;
  /** Which option of the offer it was, to fold that card; null if the offer isn't known. */
  readonly option: number | null;
  readonly flights: readonly RewardFlight[];
}

type Picker = Pick<PlayerView, 'gifts' | 'giftRecords' | 'giftOffer' | 'items' | 'board' | 'bench' | 'waiting'>;

/**
 * The Gift picked between two views of the person, if one was and it gave something at once: one
 * Gift more in `after`, with its record's gold as one flight of coins, then its items and units in the
 * order drawn. Null when no Gift was picked, or the one picked gave nothing at once.
 */
export function pickedReward(before: Picker | null, after: Picker): GiftReward | null {
  if (before === null || after.gifts.length !== before.gifts.length + 1) return null;
  const last = after.gifts.length - 1;
  const gift = after.gifts[last]!;
  const record = after.giftRecords[last];
  if (record === undefined || record.gift !== gift) return null;
  const flights: RewardFlight[] = [];
  if (record.gold > 0 && GIFTS[gift].economy?.gold !== undefined) flights.push({ kind: 'gold', amount: record.gold });
  // The Gift's items are the last ones the person has, in the order drawn.
  const first = after.items.length - record.items.length;
  record.items.forEach((item, k) => {
    const index = after.items[first + k] === item ? first + k : after.items.lastIndexOf(item);
    flights.push({ kind: 'item', item, index });
  });
  const places = unitPlaces(before, after, record.units);
  record.units.forEach((unitId, k) => flights.push({ kind: 'unit', unitId, place: places[k]! }));
  if (flights.length === 0) return null;
  const option = before.giftOffer?.indexOf(gift) ?? -1;
  return { gift, tier: GIFTS[gift].tier, option: option < 0 ? null : option, flights };
}

/**
 * Where each unit a Gift drew went: a copy new to the bench or board, the first free one of its
 * kind; else the copy it merged into, whose star level rose; else nowhere yet, while it waits for room.
 */
function unitPlaces(before: Picker, after: Picker, drawn: readonly UnitId[]): (Place | null)[] {
  const was = new Map(ownedUnits(before).map(({ unit }) => [unit.id, unit.star]));
  const now = ownedUnits(after);
  const used = new Set<number>();
  return drawn.map((unitId) => {
    const take = (found: (typeof now)[number] | undefined) => {
      if (found === undefined) return undefined;
      used.add(found.unit.id);
      return found.place;
    };
    const fresh = take(now.find(({ unit }) => unit.unitId === unitId && !was.has(unit.id) && !used.has(unit.id)));
    if (fresh !== undefined) return fresh;
    // A merge keeps one copy's id, at a higher star level (section 7.3).
    const merged = take(now.find(({ unit }) => unit.unitId === unitId && (was.get(unit.id) ?? unit.star) < unit.star && !used.has(unit.id)));
    return merged ?? null;
  });
}

/** A point on the page, in CSS pixels. */
export interface ScreenPoint {
  x: number;
  y: number;
}

/**
 * A point along a flight's arc at `share` of the way, 0 to 1: a curve from `from` to `to` that rises
 * above both, by `lift` times the distance between them and at least 40 pixels, into `out`.
 */
export function arcInto(out: ScreenPoint, from: ScreenPoint, to: ScreenPoint, share: number, lift = 0.35): ScreenPoint {
  const rise = Math.max(40, Math.hypot(to.x - from.x, to.y - from.y) * lift);
  const control = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - rise };
  const u = 1 - share;
  out.x = u * u * from.x + 2 * u * share * control.x + share * share * to.x;
  out.y = u * u * from.y + 2 * u * share * control.y + share * share * to.y;
  return out;
}

/** A flight's arc as `steps` + 1 points from `from` to `to`, for an animation's keyframes. */
export function arcPoints(from: ScreenPoint, to: ScreenPoint, steps = 12): ScreenPoint[] {
  return Array.from({ length: steps + 1 }, (_, i) => arcInto({ x: 0, y: 0 }, from, to, i / steps));
}

/** When the flight at `index` leaves, in seconds after the card starts to fold. */
export function flightDelay(index: number): number {
  return REWARD.fold + index * REWARD.stagger;
}
