// The play page's centre panels (docs/game-spec.md section 12): the Gift offer and the banner with a
// fight's outcome. The Council is in council.ts, a round's results in results.ts, the end of the game
// in over.ts.

import { GIFTS, type Outcome, type Team } from '@lotr-tactics/sim';
import { outcomeText, type PlayFlow } from '../flow.js';
import { GIFT_TIER_ICONS } from '../icons.js';
import { TIER_NAMES, giftEffects } from '../gifts.js';
import { actionTip } from '../tips.js';
import { el, icon, rebuild, setEnabled } from '../ui/dom.js';
import { setTip } from '../ui/tooltip.js';

export { renderCouncil } from './council.js';
export { renderOver } from './over.js';

const element = (id: string) => document.getElementById(id) as HTMLElement;


// Gifts of Lothlórien

export function renderGiftOffer(flow: PlayFlow): void {
  const p = flow.me();
  const offer = p.giftOffer;
  if (offer === null) return;
  const tier = offer.length > 0 ? GIFTS[offer[0]!].tier : null;
  rebuild(element('gift-tier'), `${tier}`, () => (tier === null ? [] : [el('span', `tier-label tier-${tier}`, icon(GIFT_TIER_ICONS[tier]), TIER_NAMES[tier])]));
  rebuild(element('gift-options'), JSON.stringify(offer), () =>
    offer.map((id, option) => {
      const { name, tier: giftTier } = GIFTS[id];
      const card = el(
        'button',
        `gift-card tier-${giftTier}`,
        el('span', 'gift-icon', icon(GIFT_TIER_ICONS[giftTier])),
        el('span', 'gift-name', name),
        el('span', 'gift-effects', ...giftEffects(id).map((line) => el('span', '', line))),
      );
      card.addEventListener('click', () => flow.act({ type: 'gift', option }));
      return card;
    }),
  );
  const reroll = element('reroll-gifts');
  setEnabled(reroll, !p.giftRerolled);
  if (reroll.dataset.tipped === undefined) {
    reroll.dataset.tipped = '';
    setTip(reroll, () => {
      const check = flow.check({ type: 'rerollGifts' });
      return actionTip('Reroll the Gifts', 'Three new Gifts of the same tier, once per offer.', check.ok ? null : check.reason);
    });
  }
}

/** The banner over a finished fight: Victory, Defeat or Draw for the person's team. */
export function renderBanner(banner: HTMLElement, outcome: Outcome, team: Team): void {
  const text = outcomeText(outcome, team);
  rebuild(banner, text, () => {
    banner.className = `outcome-banner ${text.toLowerCase()}`;
    return [el('span', 'banner-line'), icon(text === 'Victory' ? 'trophy' : text === 'Defeat' ? 'knockout' : 'pvp'), el('span', 'banner-text', text), el('span', 'banner-line')];
  });
}
