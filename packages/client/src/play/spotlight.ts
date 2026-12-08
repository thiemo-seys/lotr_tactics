// The trait spotlight on the play page (docs/game-spec.md section 12, The spotlight): which trait's
// line in the trait tracker is hovered or has the keyboard's focus, and the shop's cards lit or
// darkened for it. The scene lights the units (spotlight.ts), from the match given to `light`.

import type { TraitId } from '@lotr-tactics/sim';
import type { SpotMatch } from '../spotlight.js';
import { countsTowards } from '../traits.js';

export class TraitSpotlight {
  /** The trait in the spotlight, the one under the pointer before the one with the focus. */
  private trait: TraitId | null = null;
  private hovered: TraitId | null = null;
  private focused: TraitId | null = null;
  /** One match for each trait, so the same trait is the same match to the scene. */
  private readonly matches = new Map<TraitId, NonNullable<SpotMatch>>();

  constructor(
    private readonly tracker: HTMLElement,
    private readonly shop: HTMLElement,
    private readonly light: (match: SpotMatch) => void,
  ) {
    tracker.addEventListener('pointerover', (event) => this.hover(traitOf(event.target)));
    tracker.addEventListener('pointerleave', () => this.hover(null));
    tracker.addEventListener('focusin', (event) => this.focus(traitOf(event.target)));
    tracker.addEventListener('focusout', () => this.focus(null));
    // The tracker's lines are built afresh when the counts change, and the panel hides between steps,
    // so neither event may come: a trait whose line has gone, or a hidden tracker, lights nothing.
    new MutationObserver(() => {
      if (tracker.hidden) this.hovered = this.focused = null;
      if (this.hovered !== null && !this.hasLine(this.hovered)) this.hovered = null;
      if (this.focused !== null && !this.hasLine(this.focused)) this.focused = null;
      this.choose();
    }).observe(tracker, { childList: true, attributes: true, attributeFilter: ['hidden'] });
    // The shop's cards are built afresh when the shop changes, as a reroll while the spotlight is on.
    new MutationObserver(() => this.markShop()).observe(shop, { childList: true });
  }

  private hover(trait: TraitId | null): void {
    this.hovered = trait;
    this.choose();
  }

  private focus(trait: TraitId | null): void {
    this.focused = trait;
    this.choose();
  }

  private hasLine(trait: TraitId): boolean {
    return this.tracker.querySelector(`.trait-row[data-trait="${trait}"]`) !== null;
  }

  private choose(): void {
    const trait = this.hovered ?? this.focused;
    if (trait === this.trait) return;
    this.trait = trait;
    this.light(trait === null ? null : this.matchOf(trait));
    this.markShop();
  }

  private matchOf(trait: TraitId): NonNullable<SpotMatch> {
    let match = this.matches.get(trait);
    if (match === undefined) {
      match = (unit) => countsTowards(trait, unit);
      this.matches.set(trait, match);
    }
    return match;
  }

  /** Darkens the shop's cards without the trait, and raises its badge on those with it. */
  private markShop(): void {
    const { trait } = this;
    this.shop.classList.toggle('spotlit', trait !== null);
    for (const card of this.shop.querySelectorAll<HTMLElement>('.unit-card')) {
      const unitId = card.dataset.unit;
      const lit = trait !== null && unitId !== undefined && countsTowards(trait, { unitId, items: [] });
      card.classList.toggle('spot-lit', lit);
      card.classList.toggle('spot-dark', trait !== null && !lit);
      for (const badge of card.querySelectorAll<HTMLElement>('.card-foot .trait-badge')) badge.classList.toggle('spot-lit', lit && badge.dataset.trait === trait);
    }
  }
}

/** The trait of the tracker's line an event came from, if any. */
function traitOf(target: EventTarget | null): TraitId | null {
  const row = target instanceof Element ? target.closest<HTMLElement>('.trait-row') : null;
  return (row?.dataset.trait as TraitId | undefined) ?? null;
}
