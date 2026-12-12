import type { TraitId } from '@lotr-tactics/sim';
import type { TraitLit } from '../sigils.js';
import { TRAIT_COLOURS, countsTowards } from '../traits.js';
import { traitBadge } from '../ui/chips.js';
import { el } from '../ui/dom.js';

interface SceneHighlight {
  show(lit: TraitLit | null): void;
}

export function traitHighlight(tracker: HTMLElement, shop: HTMLElement, scene: SceneHighlight): void {
  new TraitHover(tracker, shop, scene);
}

class TraitHover {
  private trait: TraitId | null = null;
  private hovered: TraitId | null = null;
  private focused: TraitId | null = null;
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
    new MutationObserver(() => {
      if (tracker.hidden) this.hovered = this.focused = null;
      if (this.hovered !== null && !this.hasLine(this.hovered)) this.hovered = null;
      if (this.focused !== null && (!this.hasLine(this.focused) || !tracker.contains(document.activeElement))) this.focused = null;
      this.choose();
    }).observe(tracker, { childList: true, attributes: true, attributeFilter: ['hidden'] });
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

  private markShop(): void {
    const { trait } = this;
    for (const card of this.shop.querySelectorAll<HTMLElement>('.unit-card')) {
      const unitId = card.dataset.unit;
      const lit = trait !== null && unitId !== undefined && countsTowards(trait, { unitId, items: [] });
      card.classList.toggle('trait-lit', lit);
      if (lit) card.style.setProperty('--trait', TRAIT_COLOURS[trait]);
      for (const badge of card.querySelectorAll<HTMLElement>('.card-foot .trait-badge')) badge.classList.toggle('trait-lit', lit && badge.dataset.trait === trait);
      card.querySelector('.sigil-frame')?.remove();
      if (lit) card.append(el('span', 'sigil-frame', traitBadge(trait, true)));
    }
  }
}

function traitOf(target: EventTarget | null): TraitId | null {
  const row = target instanceof Element ? target.closest<HTMLElement>('.trait-row') : null;
  return (row?.dataset.trait as TraitId | undefined) ?? null;
}
