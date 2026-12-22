import { assetUrl } from '../assets.js';
import type { PlayFlow } from '../flow.js';
import { menuNews, newUnits, newsDate, versionTag, type NewsPost } from '../news.js';
import { el, icon, rebuild, setText, show } from '../ui/dom.js';
import { setTip } from '../ui/tooltip.js';
import { portraitOrEmblem } from '../ui/tip-card.js';

const element = (id: string) => document.getElementById(id) as HTMLElement;

export function setUpMenu(version: string, protocol: number): void {
  setText(element('version'), `v${version} · protocol ${protocol}`);
  (element('key-art') as HTMLImageElement).src = assetUrl('keyArt', 'menu');
  const title = element('menu-title');
  const name = title.textContent.trim();
  const split = name.lastIndexOf(' ');
  if (split > 0) title.replaceChildren(el('span', 'game-title-main', name.slice(0, split)), ' ', el('span', 'game-title-sub', name.slice(split + 1)));
  const posts = menuNews();
  element('news-list').replaceChildren(...posts.map((post, i) => el('li', '', newsPost(post, version, i === 0))));
  show(element('news'), posts.length > 0);
}

function newsPost(post: NewsPost, version: string, open: boolean): HTMLDetailsElement {
  const details = el(
    'details',
    'news-post',
    el(
      'summary',
      '',
      el('span', 'news-post-title', post.title),
      el(
        'span',
        'news-post-meta',
        el('time', '', newsDate(post.date)),
        post.version === undefined ? null : el('span', 'news-post-version', versionTag(post.version, version)),
      ),
    ),
    el('p', 'news-post-text', post.text),
    post.points === undefined ? null : el('ul', 'news-post-points', ...post.points.map((point) => el('li', '', point))),
    post.units === undefined ? null : el('ol', 'news-units', ...newUnits(post.units).map(newUnit)),
  );
  details.querySelector('time')!.dateTime = post.date;
  details.open = open;
  return details;
}

function newUnit(unit: ReturnType<typeof newUnits>[number]): HTMLLIElement {
  return el(
    'li',
    `new-unit cost-${unit.cost}`,
    el('span', 'new-unit-face', portraitOrEmblem(unit.id)),
    el('span', 'new-unit-text', el('span', 'new-unit-name', unit.name), el('span', 'new-unit-traits', unit.traits.join(' · '))),
    el('span', 'new-unit-cost', icon('coin'), el('span', 'hidden-label', 'Cost '), String(unit.cost)),
  );
}

export function accountMark(): HTMLElement {
  const mark = el('span', 'account-mark', icon('account'), el('span', 'hidden-label', 'Signed in'));
  setTip(mark, { title: 'Signed in' });
  return mark;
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
