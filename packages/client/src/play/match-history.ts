import type { PastGame, PastGameLine, PastGames } from '@lotr-tactics/server';
import { icon, el, setText, show } from '../ui/dom.js';
import { BOTS_ONLY, gameLength, outcomeLabel, pastTraits, pastUnits, playedOn } from '../past-game.js';
import { isUnit, traitName, unitName } from '../past-content.js';
import { medal } from '../players.js';
import { portraitUrl } from '../portraits.js';
import { image, renderPastGame } from './over.js';
import '../styles/match-history.css';

const DOWN = "The server can't reach its games right now. Try again in a moment.";
const SIGNED_OUT = 'You are signed out. Sign in again to see your games.';
const NONE = 'The games you play while signed in are listed here.';
const FACES = 5;
const TRAITS_SHOWN = 3;

export class MatchHistory {
  private readonly list = document.getElementById('history-list') as HTMLElement;
  private readonly message = document.getElementById('history-message') as HTMLElement;
  private readonly more = document.getElementById('history-more') as HTMLButtonElement;
  private readonly game = document.getElementById('past-game') as HTMLElement;
  private after: string | null = null;
  private listing = 0;
  private opening = 0;

  constructor() {
    this.more.addEventListener('click', () => void this.load(this.after));
  }

  opened(): void {
    this.list.replaceChildren();
    show(this.more, false);
    this.say('');
    void this.load(null);
  }

  closeGame(): boolean {
    if (this.game.hidden) return false;
    show(this.game, false);
    this.list.querySelector<HTMLElement>('[data-open]')?.focus();
    return true;
  }

  private async load(after: string | null): Promise<void> {
    const listing = ++this.listing;
    this.more.disabled = true;
    const answer = await ask<PastGames>(after === null ? '' : `?after=${after}`);
    if (listing !== this.listing) return;
    this.more.disabled = false;
    if (typeof answer === 'number') {
      this.say(reason(answer));
      return;
    }
    this.after = answer.more;
    this.list.append(...answer.games.map((game) => this.line(game)));
    show(this.more, answer.more !== null);
    this.say(this.list.childElementCount === 0 ? NONE : '');
  }

  private line(game: PastGameLine): HTMLLIElement {
    const prize = game.place === null ? null : medal(game.place);
    const units = pastUnits(game.board);
    const traits = pastTraits(game.traits).slice(0, TRAITS_SHOWN);
    const button = el(
      'button',
      'past-line',
      el('span', `past-place${prize === null ? '' : ` medal-${prize}`}${game.place === null ? ' words' : ''}`, prize === null ? null : icon(game.place === 1 ? 'trophy' : 'medal'), outcomeLabel(game)),
      el('span', 'past-faces', ...units.slice(0, FACES).map(({ unitId }) => face(unitId))),
      el('span', 'past-traits', traits.map((t) => `${traitName(t.trait)} ${t.count}`).join(' · ')),
      el('span', 'past-when', el('span', '', playedOn(game.startedAt)), el('span', 'past-length', gameLength(game.seconds), game.botsOnly ? el('span', 'past-bots', icon('bot'), BOTS_ONLY) : null)),
    );
    button.addEventListener('click', () => void this.open(game.id, button));
    return el('li', '', button);
  }

  private async open(id: string, button: HTMLElement): Promise<void> {
    const opening = ++this.opening;
    const answer = await ask<PastGame>(`/${id}`);
    if (opening !== this.opening || button.offsetParent === null) return;
    if (typeof answer === 'number') {
      this.say(reason(answer));
      return;
    }
    this.say('');
    this.list.querySelector('[data-open]')?.removeAttribute('data-open');
    button.dataset.open = '';
    renderPastGame(this.game, answer, () => this.closeGame());
    show(this.game, true);
    this.game.querySelector('button')?.focus();
  }

  private say(text: string): void {
    setText(this.message, text);
    show(this.message, text !== '');
  }
}

function face(unitId: string): HTMLElement {
  const url = isUnit(unitId) ? portraitUrl(unitId) : null;
  if (url === null) return el('span', 'past-face', icon('person'));
  const picture = image(url);
  picture.alt = unitName(unitId);
  return el('span', 'past-face', picture);
}

function reason(status: number): string {
  return status === 401 ? SIGNED_OUT : DOWN;
}

async function ask<T>(path: string): Promise<T | number> {
  try {
    const response = await fetch(`/api/account/games${path}`);
    return response.ok ? ((await response.json()) as T) : response.status;
  } catch {
    return 0;
  }
}
