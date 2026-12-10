// The Gift offer on the play page (docs/game-spec.md section 12, Gifts): the three Gifts dealt over
// the dimmed board as tall gilded cards, each with its art, tag and effect; picked with a click or
// the keys 1, 2 and 3. It can be put away to see and arrange the board behind it, as TFT's augments
// can, by its button or the B key (see-board.ts), until the person brings it back or the offer changes. What each card shows is worked out in
// gift-art.ts; the reward arriving from the picked card is in rewards.ts.

import { GIFTS, type GiftId } from '@lotr-tactics/sim';
import type { PlayFlow } from '../flow.js';
import { GIFT_ART, giftEffectParts, giftTag } from '../gift-art.js';
import { TIER_NAMES } from '../gifts.js';
import { GIFT_TIER_ICONS } from '../icons.js';
import { portraitUrl } from '../portraits.js';
import { SeeBoard } from '../see-board.js';
import { actionTip } from '../tips.js';
import { el, icon, kbd, rebuild, setEnabled, show } from '../ui/dom.js';
import { setTip } from '../ui/tooltip.js';

const element = (id: string) => document.getElementById(id) as HTMLElement;

export class GiftOffer {
  private readonly panel = element('gift-offer');
  private readonly options = element('gift-options');
  private readonly reroll = element('reroll-gifts');
  private readonly reopen = element('show-gifts');
  /** Whether the person has put the offer away, keyed by the offer, so a new one comes back. */
  readonly seeBoard = new SeeBoard();

  /** `loading`: whether the loading screen covers the page, when the offer's keys do nothing. */
  constructor(
    private readonly flow: PlayFlow,
    loading: () => boolean,
  ) {
    element('hide-gifts').addEventListener('click', () => this.seeBoard.toggle());
    this.reopen.addEventListener('click', () => this.seeBoard.toggle());
    this.reroll.addEventListener('click', () => flow.act({ type: 'rerollGifts' }));
    setTip(this.reroll, () => {
      const check = flow.check({ type: 'rerollGifts' });
      return actionTip('Reroll the Gifts', 'Three new Gifts of the same tier, once per offer.', check.ok ? null : check.reason);
    });
    window.addEventListener('keydown', (event) => {
      if (this.panel.hidden || loading() || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.target instanceof HTMLInputElement) return;
      const option = ['1', '2', '3'].indexOf(event.key);
      if (option < 0 || option >= (flow.me().giftOffer?.length ?? 0)) return;
      event.preventDefault();
      flow.act({ type: 'gift', option });
    });
  }

  /** Each frame: the person's offer while they plan on their own board, or null. */
  render(offer: readonly GiftId[] | null): void {
    const hidden = this.seeBoard.update(offer === null ? null : JSON.stringify(offer));
    show(this.panel, offer !== null && !hidden);
    show(this.reopen, hidden);
    if (offer === null || hidden) return;
    const tier = offer.length > 0 ? GIFTS[offer[0]!].tier : null;
    if (tier !== null && this.panel.dataset.tier !== tier) this.panel.dataset.tier = tier;
    rebuild(element('gift-tier'), `${tier}`, () => (tier === null ? [] : [el('span', `tier-label tier-${tier}`, icon(GIFT_TIER_ICONS[tier]), `${TIER_NAMES[tier]} Gift`)]));
    rebuild(this.options, JSON.stringify(offer), () => offer.map((id, option) => this.card(id, option)));
    setEnabled(this.reroll, !this.flow.me().giftRerolled);
  }

  /** A Gift's card: its tier's gem over a gilded frame, its art, its tag, name and effect, and its key. */
  private card(id: GiftId, option: number): HTMLElement {
    const { name, tier } = GIFTS[id];
    const tag = giftTag(id);
    const card = el(
      'button',
      `gift-card tier-${tier}`,
      el(
        'span',
        'gc-face',
        art(id),
        el('span', 'gc-tag', icon(tag.icon), `${tag.kind} · ${tag.when}`),
        el('span', 'gc-name', name),
        el('span', 'gc-rule'),
        el('span', 'gc-effects', ...giftEffectParts(id).map((parts) => el('span', '', ...parts.map((p) => (p.number ? el('b', '', p.text) : p.text))))),
        el('span', 'gc-key', kbd(`${option + 1}`)),
      ),
      el('span', 'gc-gem', icon(GIFT_TIER_ICONS[tier])),
    );
    card.setAttribute('aria-label', `Choose ${name}`);
    card.style.setProperty('--deal', `${option}`);
    card.addEventListener('click', () => this.flow.act({ type: 'gift', option }));
    return card;
  }
}

/** A card's art: its scene, with its units' portraits standing in it, or its kind's emblem. */
function art(id: GiftId): HTMLElement {
  const { scene, units } = GIFT_ART[id];
  const people = units.flatMap((unit, i) => {
    const url = portraitUrl(unit);
    if (url === null) return [];
    const img = el('img', `gc-unit ${units.length === 1 ? 'solo' : i === 0 ? 'left' : 'right'}`);
    img.src = url;
    img.alt = '';
    img.draggable = false;
    return [img];
  });
  const figure = people.length > 0 ? people : [el('span', 'gc-emblem', icon(giftTag(id).icon))];
  return el('span', `gc-art scene-${scene}`, ...figure, el('span', 'gc-shine'));
}
