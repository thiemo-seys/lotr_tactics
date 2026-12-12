import type { CombatEvent, Team } from '@lotr-tactics/sim';
import { calloutInto, calloutsOf, type Callout, type CalloutFrame } from '../callouts.js';
import type { Opening } from '../opening.js';
import { GIFT_TIER_ICONS } from '../icons.js';
import { el, icon } from './dom.js';

interface Plaque {
  readonly callout: Callout;
  readonly element: HTMLElement;
  opacity: number;
  offset: number;
}

export class CalloutView {
  private readonly root = el('div', 'gift-callouts');
  private readonly near = el('div', 'gift-callout-stack near');
  private readonly far = el('div', 'gift-callout-stack far');
  private plaques: Plaque[] = [];
  private readonly frame: CalloutFrame = { opacity: 0, offset: 1 };

  constructor(container: HTMLElement) {
    this.root.setAttribute('aria-hidden', 'true');
    this.root.append(this.near, this.far);
    container.append(this.root);
  }

  show(events: readonly CombatEvent[], side: Team, opening?: Opening): void {
    this.clear();
    this.plaques = calloutsOf(events, opening).map((callout) => {
      const element = el('div', `gift-callout tier-${callout.tier}`, icon(GIFT_TIER_ICONS[callout.tier]), el('span', '', callout.name));
      element.style.opacity = '0';
      (callout.team === side ? this.near : this.far).append(element);
      return { callout, element, opacity: 0, offset: 1 };
    });
  }

  update(seconds: number, still: boolean): void {
    const { frame } = this;
    for (let i = 0; i < this.plaques.length; i++) {
      const plaque = this.plaques[i]!;
      calloutInto(frame, plaque.callout, seconds, still);
      const opacity = Math.round(frame.opacity * 100) / 100;
      const offset = Math.round(frame.offset * 100) / 100;
      if (opacity !== plaque.opacity) {
        plaque.opacity = opacity;
        plaque.element.style.opacity = String(opacity);
        plaque.element.style.visibility = opacity > 0 ? 'visible' : 'hidden';
      }
      if (offset !== plaque.offset) {
        plaque.offset = offset;
        plaque.element.style.transform = offset === 0 ? '' : `translateX(${-offset * 110}%)`;
      }
    }
  }

  clear(): void {
    this.plaques = [];
    this.near.replaceChildren();
    this.far.replaceChildren();
  }
}
