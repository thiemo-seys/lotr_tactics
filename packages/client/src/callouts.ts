// What a fight shows of its Gifts in the page, over the 3D view (docs/viewer-spec.md section 5,
// Effects, Gifts): a plaque naming each Gift as its `gift` event plays, at the edge of the screen on
// its team's side, and the part of a unit's mana bar that a Gift gave, tinted until its first cast.
// The 3D marks are effects.ts's. No Three.js or DOM, so it can be tested; ui/callouts.ts draws the
// plaques and ui/labels.ts the mana.

import { GIFTS, TICKS_PER_SECOND, type CombatEvent, type GiftId, type GiftTier, type Team, type UnitState } from '@lotr-tactics/sim';
import { TIER_RANK } from './gifts.js';
import type { Opening } from './opening.js';

/**
 * A callout's timing, in seconds of fight time: it slides in over `slide`, holds `hold`, and fades
 * over `fade`; each after the first on its side starts `stagger` later than the one before.
 */
export const CALLOUT = { slide: 0.2, hold: 1.6, fade: 0.3, stagger: 0.15 } as const;

/** A plaque naming a Gift as its `gift` event plays. */
export interface Callout {
  readonly team: Team;
  readonly gift: GiftId;
  readonly name: string;
  readonly tier: GiftTier;
  /** Its place in its side's stack, from 0, in the order of the events. */
  readonly slot: number;
  /** When it starts to slide in, in seconds from the fight's start: below 0 in the lead-in. */
  readonly start: number;
}

/**
 * A callout for each `gift` event, in their order, stacked on each team's side: each as its Gift's
 * turn in the lead-in starts (opening.ts), or 0.15 s apart in a fight whose Gifts take no turns.
 */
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

/** How a callout shows at a moment: how opaque, and how far it still has to slide in, as a share of its width. */
export interface CalloutFrame {
  opacity: number;
  offset: number;
}

/**
 * A callout at `seconds` of fight time, into `out`: sliding in, holding, fading, or gone (opacity
 * 0). Under reduced motion (`still`) it appears without sliding, and still fades, since a fade isn't
 * motion. Allocates nothing, so it can run every frame.
 */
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
    // Eases out: quick at first, settling into place.
    const share = t / slide;
    const eased = 1 - (1 - share) * (1 - share);
    out.opacity = eased;
    out.offset = 1 - eased;
  } else if (t >= slide + hold) {
    out.opacity = 1 - (t - slide - hold) / fade;
  }
  return out;
}

/** The part of a unit's mana bar a Gift gave: from its own starting mana to what it starts with. */
export interface GiftMana {
  readonly from: number;
  readonly to: number;
  readonly max: number;
  readonly tier: GiftTier;
}

/**
 * The mana each unit a mana Gift's `gift` event lists starts with from its Gifts, by unit id: from
 * its own starting mana up to what its team's Gifts' mana makes it, capped at its max mana, as the
 * fight starts it (docs/sim-spec.md section 12.5). Its tier is the highest among those Gifts.
 */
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

/** Whether a unit's mana going from `was` to `now` is a cast, which ends its Gift's tint: mana only falls when spent. */
export function castSpent(was: number, now: number): boolean {
  return now < was;
}
