// How a shop card marks a unit the person already has, what a click on a card does, and the sale
// the shop bar offers while a unit is dragged (docs/game-spec.md section 12). No Three.js or DOM, so it can be tested.

import { BENCH_FULL, UNITS, sellPrice, type ActionResult, type Star, type UnitId } from '@lotr-tactics/sim';

/**
 * How a shop card is marked, from the star levels of the person's copies of its unit on the bench
 * and the board and whether buying it merges at once (the sim's `completesMerge`): `none` without
 * a copy, `owned` with one, and `completes` when buying it makes a 2★ from two 1★ copies now.
 */
export type ShopMark = 'none' | 'owned' | 'completes';

export function shopMark(owned: readonly Star[], merges: boolean): ShopMark {
  if (owned.length === 0) return 'none';
  return merges ? 'completes' : 'owned';
}

/**
 * What a shop card shows and does, from the rules' answer to buying it: `buy` buys it; `bench-full`
 * looks like `buy`, with no reason on the card, and a click shows that the bench is full instead;
 * `refused` is greyed out with the reason on the card, and a click does nothing. A full bench is
 * `refused` too while `ownBench` is false, when another player's bench is on screen.
 */
export type ShopBuy = 'buy' | 'bench-full' | 'refused';

export function shopBuy(result: ActionResult, ownBench: boolean): ShopBuy {
  if (result.ok) return 'buy';
  return result.reason === BENCH_FULL && ownBench ? 'bench-full' : 'refused';
}

/**
 * What the shop bar offers while a unit is dragged: its name and the gold it sells for.
 */
export interface SaleOffer {
  readonly name: string;
  readonly price: number;
}

/** The sale offered for a dragged unit, from the rules' answer to selling it; null when it can't be sold now. */
export function saleOffer(unit: { readonly unitId: UnitId; readonly star: Star }, result: ActionResult): SaleOffer | null {
  if (!result.ok) return null;
  return { name: UNITS[unit.unitId].name, price: sellPrice(unit) };
}

/**
 * Whether the compact layout's shop drawer is open (docs/game-spec.md section 12, Phones and
 * tablets): it opens at the start of each planning step and stays open while the person buys; its
 * Shop button opens and closes it, and a tap on the board or picking up a unit that can be sold
 * closes it, when the strip it opens from becomes the place to sell the unit. It shuts when planning
 * ends and the fight starts, and stays shut while a Gift offer or a Council is up, opening once the
 * Gift is chosen if the planning step began under the offer.
 */
export class ShopDrawer {
  open = false;
  /** Whether a Gift offer or a Council is up, which keeps the drawer shut and its button from opening it. */
  held = false;
  /** The planning step last seen, by its round, or null outside planning. */
  private planning: string | null = null;
  /** Whether the drawer opens once the offer it is held shut for is dealt with. */
  private due = false;

  /**
   * Follows the page's step: `planning` names the planning step on screen by its round, or is null
   * outside planning; `offer` is whether a Gift offer or a Council is up. A new planning step opens
   * the drawer, once no offer is up; the end of one shuts it.
   */
  step(planning: string | null, offer = false): void {
    if (planning !== this.planning) {
      this.due = planning !== null;
      if (planning === null) this.open = false;
    }
    this.planning = planning;
    this.held = offer;
    if (offer) this.open = false;
    else if (this.due) {
      this.open = true;
      this.due = false;
    }
  }

  /** The Shop button, which does nothing while an offer is up. */
  toggle(): void {
    if (!this.held) this.open = !this.open;
  }

  /** A tap on the board, or a unit that can be sold picked up. */
  close(): void {
    this.open = false;
  }
}
