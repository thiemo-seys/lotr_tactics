import { LOBBY, type LobbyView, type OpenLobby } from '@lotr-tactics/server';
import { lobbyCount } from '../lobby-watch.js';
import { el, icon, setText, show, toggle } from '../ui/dom.js';
import { picture, setPicture } from '../ui/picture.js';
import { setTip } from '../ui/tooltip.js';
import { accountMark } from './menu.js';
import '../styles/open-lobbies.css';

interface Row {
  readonly item: HTMLLIElement;
  readonly face: HTMLElement;
  readonly name: HTMLElement;
  readonly mark: HTMLElement;
  readonly people: HTMLElement;
  readonly button: HTMLButtonElement;
}

export class OpenLobbyList {
  private readonly panel = document.getElementById('open-lobbies') as HTMLElement;
  private readonly list = this.panel.querySelector('ul')!;
  private readonly none = this.panel.querySelector('p')!;
  private readonly count = document.getElementById('friends-count') as HTMLElement;
  private readonly rows = new Map<string, Row>();
  private shown: readonly OpenLobby[] | null = null;

  constructor(private readonly join: (code: string) => void) {}

  render(lobbies: readonly OpenLobby[] | null): void {
    if (lobbies === this.shown) return;
    this.shown = lobbies;
    toggle(this.panel, 'unknown', lobbies === null);
    show(this.none, lobbies?.length === 0);
    setText(this.count, lobbyCount(lobbies));
    toggle(this.count, 'some', (lobbies?.length ?? 0) > 0);
    const listed = lobbies ?? [];
    const codes = new Set(listed.map((lobby) => lobby.code));
    for (const [code, row] of this.rows) {
      if (codes.has(code)) continue;
      row.item.remove();
      this.rows.delete(code);
    }
    listed.forEach((lobby, i) => {
      const row = this.row(lobby.code);
      setText(row.name, lobby.hostName);
      setPicture(row.face, lobby.hostPicture);
      show(row.mark, lobby.hostPicture !== null);
      setText(row.people, `${lobby.people}/${LOBBY.seats}`);
      row.button.setAttribute('aria-label', `Join ${lobby.hostName}${lobby.hostPicture !== null ? ' (signed in)' : ''}, ${lobby.people} of ${LOBBY.seats} seats taken`);
      if (this.list.children[i] !== row.item) this.list.insertBefore(row.item, this.list.children[i] ?? null);
    });
  }

  private row(code: string): Row {
    const known = this.rows.get(code);
    if (known !== undefined) return known;
    const face = picture(null);
    const name = el('span', 'open-lobby-name');
    const mark = accountMark();
    const people = el('span', 'open-lobby-people');
    const button = el('button', 'open-lobby', face, el('span', 'open-lobby-host', name, mark), el('span', 'open-lobby-seats', icon('person'), people), el('span', 'open-lobby-join', 'Join'));
    button.toggleAttribute('data-stay', true);
    button.addEventListener('click', () => this.join(code));
    const row = { item: el('li', '', button), face, name, mark, people, button };
    this.rows.set(code, row);
    return row;
  }
}

export function openSwitch(set: (open: boolean) => void): (lobby: LobbyView, you: number) => void {
  const button = document.getElementById('open-lobby') as HTMLButtonElement;
  setTip(button, { title: 'Listed on the menu, to join without the code' });
  button.addEventListener('click', () => set(button.getAttribute('aria-pressed') !== 'true'));
  return (lobby, you) => {
    show(button, lobby.host === you);
    const pressed = String(lobby.open);
    if (button.getAttribute('aria-pressed') !== pressed) button.setAttribute('aria-pressed', pressed);
  };
}
