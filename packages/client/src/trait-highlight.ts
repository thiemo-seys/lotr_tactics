// The play page's trait highlight in the scene (docs/game-spec.md section 12, The trait highlight):
// the trait hovered on the trait tracker, shown in the look the person chose in the menu, a
// spotlight (spotlight.ts) or sigils (sigils.ts), or not at all. Only one look shows at a time.

import type { Object3D } from 'three';
import type { HighlightStyle } from './look.js';
import { Sigils, type SigilTexture } from './sigils.js';
import { Spotlight, type SpotView, type TraitLit } from './spotlight.js';

export class TraitHighlight {
  /** What the looks draw, which the scene adds. */
  readonly objects: readonly Object3D[];
  private readonly spotlight: Spotlight;
  private readonly sigils: Sigils;
  private lit: TraitLit | null = null;
  private style: HighlightStyle = 'spotlight';

  /**
   * `dim` sets the arena's lights to a share of their strength (arena.ts, ArenaStage.dim) and
   * `changed` asks the scene for a frame.
   */
  constructor(
    dim: (share: number) => void,
    private readonly changed: () => void,
    texture?: SigilTexture,
  ) {
    this.spotlight = new Spotlight(dim);
    this.sigils = new Sigils(changed, texture);
    this.objects = [this.spotlight.group, this.sigils.group];
  }

  /** Highlights the units of the trait `lit`, or none. */
  show(lit: TraitLit | null): void {
    this.lit = lit;
    this.apply();
  }

  /** Shows the trait in `style` from now on, the one hovered now included. */
  setStyle(style: HighlightStyle): void {
    this.style = style;
    this.apply();
  }

  /** Readies the looks for the frame about to be drawn (Spotlight.update, Sigils.update). */
  update(planning: ReadonlyMap<unknown, SpotView>, fight: readonly SpotView[], seconds: number, still: boolean): void {
    this.spotlight.update(planning.values(), fight);
    this.sigils.update(planning.values(), fight, seconds, still);
  }

  private apply(): void {
    const { lit, style } = this;
    const lighting = this.spotlight.set(style === 'spotlight' ? (lit?.match ?? null) : null);
    const placing = this.sigils.set(style === 'sigils' ? lit : null);
    if (lighting || placing) this.changed();
  }
}
