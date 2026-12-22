import { assetUrl } from '../assets.js';
import type { PlayFlow } from '../flow.js';
import { el, icon, rebuild, setText, show } from '../ui/dom.js';
import { setTip } from '../ui/tooltip.js';

const element = (id: string) => document.getElementById(id) as HTMLElement;

export function setUpMenu(version: string, protocol: number): void {
  setText(element('version'), `v${version} · protocol ${protocol}`);
  (element('key-art') as HTMLImageElement).src = assetUrl('keyArt', 'menu');
  const title = element('menu-title');
  const name = title.textContent.trim();
  const split = name.lastIndexOf(' ');
  if (split > 0) title.replaceChildren(el('span', 'game-title-main', name.slice(0, split)), ' ', el('span', 'game-title-sub', name.slice(split + 1)));
}

export function accountMark(): HTMLElement {
  const mark = el('span', 'account-mark', icon('account'), el('span', 'hidden-label', 'Signed in'));
  setTip(mark, { title: 'Signed in' });
  return mark;
}

export function renderMenu(flow: PlayFlow, withFriends: boolean): void {
  for (const [id, here] of [['menu-message', !withFriends], ['friends-message', withFriends]] as const) {
    const message = element(id);
    const text = here ? flow.menuMessage : '';
    setText(message, text);
    show(message, text !== '');
  }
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
      const status = i === l.host ? `${state} ·\u00a0Host` : state;
      const card = el(
        'li',
        `seat ${seat.kind}${you ? ' you' : ''}${away ? ' away' : ''}`,
        el('span', 'seat-icon', icon(kindIcon)),
        el('span', 'seat-text', el('span', 'name-line', el('span', 'seat-name', seat.kind === 'empty' ? 'Empty' : seat.name), seat.account ? accountMark() : null), el('span', 'seat-status', status)),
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
