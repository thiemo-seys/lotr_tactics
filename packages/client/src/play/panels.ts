// The play page's centre panels (docs/game-spec.md section 12): the banner with a fight's outcome.
// The Council is in council.ts, the Gift offer in gift-offer.ts, a round's results in results.ts, the
// end of the game in over.ts.

import type { Outcome, Team } from '@lotr-tactics/sim';
import { outcomeText } from '../flow.js';
import { el, icon, rebuild } from '../ui/dom.js';

export { councilSeeBoard, renderCouncil, setUpCouncil, showCouncil } from './council.js';
export { renderOver } from './over.js';

/** The banner over a finished fight: Victory, Defeat or Draw for the person's team. */
export function renderBanner(banner: HTMLElement, outcome: Outcome, team: Team): void {
  const text = outcomeText(outcome, team);
  rebuild(banner, text, () => {
    banner.className = `outcome-banner ${text.toLowerCase()}`;
    return [el('span', 'banner-line'), icon(text === 'Victory' ? 'trophy' : text === 'Defeat' ? 'knockout' : 'pvp'), el('span', 'banner-text', text), el('span', 'banner-line')];
  });
}
