import { GIFTS, TICKS_PER_SECOND, type CombatEvent, type GiftId, type GiftTier, type Team, type UnitState } from '@lotr-tactics/sim';
import { TIER_RANK } from './gifts.js';
import type { Opening } from './opening.js';

export const CALLOUT = { slide: 0.2, hold: 1.6, fade: 0.3, stagger: 0.15 } as const;

export interface Callout {
  readonly team: Team;
  readonly gift: GiftId;
  readonly name: string;
  readonly tier: GiftTier;
  readonly slot: number;
  readonly start: number;
}

export function calloutsOf(events: readonly CombatEvent[], opening?: Opening): Callout[] {
  const slots: Record<Team, number> = { A: 0, B: 0 };
  return events.flatMap((event): Callout[] => {
    if (event.type !== 'gift') return [];
    const slot = slots[event.team]++;
    const { name, tier } = GIFTS[event.gift];
    const start = opening?.turned === true ? opening.giftTick(slot) / TICKS_PER_SECOND : event.tick / TICKS_PER_SECOND + slot * CALLOUT.stagger;
    return [{ team: event.team, gift: event.gift, name, tier, slot, start }];
  });
}

export interface CalloutFrame {
  opacity: number;
  offset: number;
}

export function calloutInto(out: CalloutFrame, callout: Pick<Callout, 'start'>, seconds: number, still = false): CalloutFrame {
  const t = seconds - callout.start;
  const { slide, hold, fade } = CALLOUT;
  out.offset = 0;
  out.opacity = 1;
  if (t < 0 || t >= slide + hold + fade) {
    out.opacity = 0;
    out.offset = 1;
  } else if (t < slide) {
    if (still) return out;
    const share = t / slide;
    const eased = 1 - (1 - share) * (1 - share);
    out.opacity = eased;
    out.offset = 1 - eased;
  } else if (t >= slide + hold) {
    out.opacity = 1 - (t - slide - hold) / fade;
  }
  return out;
}

export interface GiftMana {
  readonly from: number;
  readonly to: number;
  readonly max: number;
  readonly tier: GiftTier;
}

export function giftManaOf(events: readonly CombatEvent[], units: readonly UnitState[]): Map<number, GiftMana> {
  const given = new Map<number, { mana: number; tier: GiftTier }>();
  for (const event of events) {
    if (event.type !== 'gift') continue;
    const { tier, combat } = GIFTS[event.gift];
    const mana = combat?.startMana ?? 0;
    if (mana <= 0) continue;
    for (const unit of event.units) {
      const was = given.get(unit);
      given.set(unit, { mana: (was?.mana ?? 0) + mana, tier: was === undefined || TIER_RANK[tier] > TIER_RANK[was.tier] ? tier : was.tier });
    }
  }
  const parts = new Map<number, GiftMana>();
  for (const [id, { mana, tier }] of given) {
    const unit = units[id];
    if (unit === undefined) continue;
    const { startMana: from, maxMana: max } = unit.base;
    const to = Math.min(from + mana, max);
    if (to > from) parts.set(id, { from, to, max, tier });
  }
  return parts;
}

export function castSpent(was: number, now: number): boolean {
  return now < was;
}
