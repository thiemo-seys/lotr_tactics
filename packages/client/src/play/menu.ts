// The play page's menu and lobby screen (docs/server-spec.md section 10): the menu's key art, title
// and new units; the lobby code with a button to copy the join link, and the 8 seats as cards with
// who sits there.

import { assetUrl } from '../assets.js';
import type { PlayFlow } from '../flow.js';
import { newUnits } from '../news.js';
import { el, icon, rebuild, setText, show } from '../ui/dom.js';
import { portraitOrEmblem } from '../ui/tip-card.js';

const element = (id: string) => document.getElementById(id) as HTMLElement;

/**
 * Fills in what the menu shows from the start: the key art; the title, its last word set apart, as
 * "Tactics" is under "LOTR"; the new units, each its portrait, name, traits and cost; and the versions.
 */
export function setUpMenu(versions: string): void {
  setText(element('version'), versions);
  (element('key-art') as HTMLImageElement).src = assetUrl('keyArt', 'menu');
  const title = element('menu-title');
  const name = title.textContent.trim();
  const split = name.lastIndexOf(' ');
  if (split > 0) title.replaceChildren(el('span', 'game-title-main', name.slice(0, split)), ' ', el('span', 'game-title-sub', name.slice(split + 1)));
  const units = newUnits();
  element('new-units-list').replaceChildren(
    ...units.map((unit) => {
      return el(
        'li',
        `new-unit cost-${unit.cost}`,
        el('span', 'new-unit-face', portraitOrEmblem(unit.id)),
        el('span', 'new-unit-text', el('span', 'new-unit-name', unit.name), el('span', 'new-unit-traits', unit.traits.join(' · '))),
        el('span', 'new-unit-cost', icon('coin'), el('span', 'hidden-label', 'Cost '), String(unit.cost)),
      );
    }),
  );
  show(element('new-units'), units.length > 0);
}

export function renderMenu(flow: PlayFlow): void {
  const message = element('menu-message');
  setText(message, flow.menuMessage);
  show(message, flow.menuMessage !== '');
}

export function renderLobby(flow: PlayFlow): void {
  if (flow.lobby === null) return;
  const l = flow.lobby;
  setText(element('lobby-code'), l.code);
  rebuild(element('seats'), JSON.stringify([l, flow.you]), () =>
    l.seats.map((seat, i) => {
      const you = i === flow.you;
      const away = seat.kind === 'person' && !seat.connected;
      const kindIcon = seat.kind === 'empty' ? 'empty' : seat.kind === 'bot' ? 'bot' : 'person';
      const state = seat.kind === 'empty' ? 'Open seat' : seat.kind === 'bot' ? 'Bot' : away ? 'Away' : you ? 'You' : 'Connected';
      // The host's badge is only an icon, so the text names the host; on a narrow seat "· Host" goes onto a line of its own.
      const status = i === l.host ? `${state} ·\u00a0Host` : state;
      const card = el(
        'li',
        `seat ${seat.kind}${you ? ' you' : ''}${away ? ' away' : ''}`,
        el('span', 'seat-icon', icon(kindIcon)),
        el('span', 'seat-text', el('span', 'seat-name', seat.kind === 'empty' ? 'Empty' : seat.name), el('span', 'seat-status', status)),
        el(
          'span',
          'seat-badges',
          i === l.host ? el('span', 'badge host', icon('host')) : null,
          seat.kind === 'person' ? el('span', `badge ${away ? 'away' : 'online'}`, icon(away ? 'away' : 'connected')) : null,
        ),
      );
      return card;
    }),
  );
  show(element('start'), l.host === flow.you);
  const people = l.seats.filter((s) => s.kind === 'person').length;
  const bots = people < l.seats.length ? 'Bots will take the empty seats.' : null;
  const status = l.host === flow.you ? (bots ?? 'The lobby is full.') : bots === null ? 'Waiting for the host to start.' : `Waiting for the host to start. ${bots}`;
  setText(element('lobby-message'), flow.lobbyMessage === '' ? status : flow.lobbyMessage);
}
