import { GIFTS, ownedUnits, type GiftId, type GiftTier, type ItemId, type Place, type PlayerView, type UnitId } from '@lotr-tactics/sim';

export const REWARD = { fold: 0.3, flight: 0.6, stagger: 0.12, pulse: 0.5 } as const;

export type RewardFlight =
  | { readonly kind: 'gold'; readonly amount: number }
  | { readonly kind: 'item'; readonly item: ItemId; readonly index: number }
  | { readonly kind: 'unit'; readonly unitId: UnitId; readonly place: Place | null };

export interface GiftReward {
  readonly gift: GiftId;
  readonly tier: GiftTier;
  readonly option: number | null;
  readonly flights: readonly RewardFlight[];
}

type Picker = Pick<PlayerView, 'gifts' | 'giftRecords' | 'giftOffer' | 'items' | 'board' | 'bench' | 'waiting'>;

export function pickedReward(before: Picker | null, after: Picker): GiftReward | null {
  if (before === null || after.gifts.length !== before.gifts.length + 1) return null;
  const last = after.gifts.length - 1;
  const gift = after.gifts[last]!;
  const record = after.giftRecords[last];
  if (record === undefined || record.gift !== gift) return null;
  const flights: RewardFlight[] = [];
  if (record.gold > 0 && GIFTS[gift].economy?.gold !== undefined) flights.push({ kind: 'gold', amount: record.gold });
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
    const merged = take(now.find(({ unit }) => unit.unitId === unitId && (was.get(unit.id) ?? unit.star) < unit.star && !used.has(unit.id)));
    return merged ?? null;
  });
}

export interface ScreenPoint {
  x: number;
  y: number;
}

export function arcInto(out: ScreenPoint, from: ScreenPoint, to: ScreenPoint, share: number, lift = 0.35): ScreenPoint {
  const rise = Math.max(40, Math.hypot(to.x - from.x, to.y - from.y) * lift);
  const control = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - rise };
  const u = 1 - share;
  out.x = u * u * from.x + 2 * u * share * control.x + share * share * to.x;
  out.y = u * u * from.y + 2 * u * share * control.y + share * share * to.y;
  return out;
}

export function arcPoints(from: ScreenPoint, to: ScreenPoint, steps = 12): ScreenPoint[] {
  return Array.from({ length: steps + 1 }, (_, i) => arcInto({ x: 0, y: 0 }, from, to, i / steps));
}

export function flightDelay(index: number): number {
  return REWARD.fold + index * REWARD.stagger;
}
