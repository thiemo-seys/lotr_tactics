// The trait highlight on the play page (docs/game-spec.md section 12, The trait highlight): which
// trait's line in the trait tracker is hovered or has the keyboard's focus, the shop's cards marked
// for it, and the menu's choice of look. The scene shows the units (trait-highlight.ts).

import type { TraitId } from '@lotr-tactics/sim';
import type { HighlightStyle } from '../look.js';
import type { TraitLit } from '../spotlight.js';
import { TRAIT_COLOURS, countsTowards } from '../traits.js';
import { traitBadge } from '../ui/chips.js';
import { el } from '../ui/dom.js';
import { highlightMenu } from '../ui/highlight-choice.js';

/** What the scene shows of the trait highlight (trait-highlight.ts, TraitHighlight). */
interface SceneHighlight {
  show(lit: TraitLit | null): void;
  setStyle(style: HighlightStyle): void;
}

/** Highlights the trait hovered on `tracker` in the scene and on `shop`'s cards, in the look chosen in `menu`. */
export function traitHighlight(tracker: HTMLElement, shop: HTMLElement, menu: HTMLElement, scene: SceneHighlight): void {
  const hover = new TraitHover(tracker, shop, scene);
  highlightMenu(menu, (style) => hover.setStyle(style));
}

export class TraitHover {
  /** The trait highlighted, the one under the pointer before the one with the focus; none while the look is off. */
  private trait: TraitId | null = null;
  private hovered: TraitId | null = null;
  private focused: TraitId | null = null;
  private style: HighlightStyle = 'spotlight';
  /** One for each trait, so the same trait is the same to the scene. */
  private readonly lits = new Map<TraitId, TraitLit>();

  constructor(
    private readonly tracker: HTMLElement,
    private readonly shop: HTMLElement,
    private readonly scene: SceneHighlight,
  ) {
    tracker.addEventListener('pointerover', (event) => this.hover(traitOf(event.target)));
    tracker.addEventListener('pointerleave', () => this.hover(null));
    tracker.addEventListener('focusin', (event) => this.focus(traitOf(event.target)));
    tracker.addEventListener('focusout', () => this.focus(null));
    // The tracker's lines are built afresh when the counts change, and the panel hides between steps,
    // so neither event may come: a trait whose line has gone, or a hidden tracker, lights nothing. A
    // focused line built afresh takes the focus with it, with no focusout on the tracker, so a trait
    // keeps the focus only while something in the tracker has it.
    new MutationObserver(() => {
      if (tracker.hidden) this.hovered = this.focused = null;
      if (this.hovered !== null && !this.hasLine(this.hovered)) this.hovered = null;
      if (this.focused !== null && (!this.hasLine(this.focused) || !tracker.contains(document.activeElement))) this.focused = null;
      this.choose();
    }).observe(tracker, { childList: true, attributes: true, attributeFilter: ['hidden'] });
    // The shop's cards are built afresh when the shop changes, as a reroll while a trait is highlighted.
    new MutationObserver(() => this.markShop()).observe(shop, { childList: true });
    shop.dataset.highlight = this.style;
  }

  /** Shows traits in `style` from now on, the one hovered now included. */
  setStyle(style: HighlightStyle): void {
    this.style = style;
    this.shop.dataset.highlight = style;
    this.scene.setStyle(style);
    this.choose();
    // The same trait in a new look: its cards take the new look's marks.
    this.markShop();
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
    const trait = this.style === 'off' ? null : (this.hovered ?? this.focused);
    if (trait === this.trait) return;
    this.trait = trait;
    this.scene.show(trait === null ? null : this.litOf(trait));
    this.markShop();
  }

  private litOf(trait: TraitId): TraitLit {
    let lit = this.lits.get(trait);
    if (lit === undefined) {
      lit = { trait, match: (unit) => countsTowards(trait, unit) };
      this.lits.set(trait, lit);
    }
    return lit;
  }

  /**
   * Marks the shop's cards: those with the trait lit, with its badge on the strip raised and, for
   * sigils, a frame with its badge; those without it dark, which only the spotlight's styles show.
   */
  private markShop(): void {
    const { trait } = this;
    this.shop.classList.toggle('highlit', trait !== null);
    for (const card of this.shop.querySelectorAll<HTMLElement>('.unit-card')) {
      const unitId = card.dataset.unit;
      const lit = trait !== null && unitId !== undefined && countsTowards(trait, { unitId, items: [] });
      card.classList.toggle('spot-lit', lit);
      card.classList.toggle('spot-dark', trait !== null && !lit);
      if (lit) card.style.setProperty('--trait', TRAIT_COLOURS[trait]);
      for (const badge of card.querySelectorAll<HTMLElement>('.card-foot .trait-badge')) badge.classList.toggle('spot-lit', lit && badge.dataset.trait === trait);
      card.querySelector('.sigil-frame')?.remove();
      if (lit && this.style === 'sigils') card.append(el('span', 'sigil-frame', traitBadge(trait, true)));
    }
  }
}

/** The trait of the tracker's line an event came from, if any. */
function traitOf(target: EventTarget | null): TraitId | null {
  const row = target instanceof Element ? target.closest<HTMLElement>('.trait-row') : null;
  return (row?.dataset.trait as TraitId | undefined) ?? null;
}
