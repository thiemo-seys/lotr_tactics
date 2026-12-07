// The play page's centre panels (docs/game-spec.md section 12): the Gift offer, the end of the
// game, and the banner with a fight's outcome. The Council is in council.ts, a round's results in
// results.ts.

import { GIFTS, type Outcome, type Team } from '@lotr-tactics/sim';
import { ordinal, outcomeText, standings, type PlayFlow } from '../flow.js';
import { plural } from '../hud.js';
import { GIFT_TIER_ICONS } from '../icons.js';
import { TIER_NAMES, giftEffects } from '../gifts.js';
import { medal } from '../players.js';
import { actionTip } from '../tips.js';
import { el, icon, rebuild, setEnabled } from '../ui/dom.js';
import { setTip } from '../ui/tooltip.js';

export { renderCouncil } from './council.js';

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

// The end of the game

/** The end of the game; `alone` offers a new game against bots, for a person who had only bots to play. */
export function renderOver(panel: HTMLElement, flow: PlayFlow, alone: boolean, actions: { newGame: () => void; menu: () => void }): void {
  const s = flow.state!;
  const placement = s.me.placement!;
  const finished = s.step.kind === 'over';
  const order = standings(s.players);
  const seats = flow.lobby?.seats;
  rebuild(panel, JSON.stringify(['over', placement, finished, alone, order.map((p) => [p.seat, p.placement, p.hp]), seats]), () => {
    panel.className = `panel over${placement === 1 ? ' won' : ''}`;
    const prize = medal(placement);
    const buttons = el(
      'div',
      'actions',
      alone ? el('button', 'btn btn-primary', icon('pvp'), 'New game') : null,
      el('button', alone ? 'btn btn-secondary' : 'btn btn-primary', icon('leave'), 'Back to menu'),
    );
    const [again, back] = alone ? [buttons.children[0]!, buttons.children[1]!] : [null, buttons.children[0]!];
    again?.addEventListener('click', actions.newGame);
    back.addEventListener('click', actions.menu);
    return [
      el('p', 'eyebrow', finished ? 'The game is over' : 'The game goes on without you'),
      el('div', `place-big${prize === null ? '' : ` medal-${prize}`}`, prize === null ? null : icon(placement === 1 ? 'trophy' : 'medal'), el('span', '', ordinal(placement))),
      // The big place says it all, apart from a win.
      ...(placement === 1 ? [el('h2', 'over-title', 'You win!')] : []),
      el(
        'ol',
        'standings',
        ...order.map((p) => {
          const m = medal(p.placement);
          const rank = el('span', `rank${m === null ? '' : ` medal-${m}`}`, m === null ? (p.placement === null ? '–' : String(p.placement)) : icon('medal'));
          if (m !== null) {
            rank.setAttribute('role', 'img');
            rank.setAttribute('aria-label', ordinal(p.placement!));
          }
          return el(
            'li',
            `${p.seat === flow.you ? 'you' : ''}${p.placement === null ? ' alive' : ''}`,
            rank,
            el('span', 'who', icon(seats?.[p.seat]?.kind === 'bot' ? 'bot' : 'person'), flow.seatName(p.seat)),
            // Only players still in have something to add: their HP.
            el('span', 'state', p.placement === null ? el('span', '', icon('hp'), plural(p.hp, 'HP', 'HP')) : null),
          );
        }),
      ),
      buttons,
    ];
  });
}

/** The banner over a finished fight: Victory, Defeat or Draw for the person's team. */
export function renderBanner(banner: HTMLElement, outcome: Outcome, team: Team): void {
  const text = outcomeText(outcome, team);
  rebuild(banner, text, () => {
    banner.className = `outcome-banner ${text.toLowerCase()}`;
    return [el('span', 'banner-line'), icon(text === 'Victory' ? 'trophy' : text === 'Defeat' ? 'knockout' : 'pvp'), el('span', 'banner-text', text), el('span', 'banner-line')];
  });
}
