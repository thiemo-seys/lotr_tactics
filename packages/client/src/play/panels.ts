import type { Outcome, Team } from '@lotr-tactics/sim';
import { outcomeText } from '../flow.js';
import { el, icon, rebuild } from '../ui/dom.js';

export { councilSeeBoard, renderCouncil, setUpCouncil, showCouncil } from './council.js';
export { renderOver } from './over.js';

export function renderBanner(banner: HTMLElement, outcome: Outcome, team: Team): void {
  const text = outcomeText(outcome, team);
  rebuild(banner, text, () => {
    banner.className = `outcome-banner ${text.toLowerCase()}`;
    return [el('span', 'banner-line'), icon(text === 'Victory' ? 'trophy' : text === 'Defeat' ? 'knockout' : 'pvp'), el('span', 'banner-text', text), el('span', 'banner-line')];
  });
}
