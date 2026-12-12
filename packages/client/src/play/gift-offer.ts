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
  readonly seeBoard = new SeeBoard();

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
