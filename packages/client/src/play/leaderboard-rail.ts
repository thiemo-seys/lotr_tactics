import type { LeaderboardRow } from '@lotr-tactics/server';
import { el, setText, show } from '../ui/dom.js';
import { picture } from '../ui/picture.js';
import { DOWN, askLeaderboard, nameLine, rankCell } from './leaderboard.js';
import '../styles/leaderboard-rail.css';

const element = (id: string) => document.getElementById(id) as HTMLElement;

export class LeaderboardRail {
  private available = false;
  private asked = 0;
  private onMenu = false;

  constructor() {
    element('rail-retry').addEventListener('click', () => void this.load());
  }

  account(signIn: boolean): void {
    this.available = signIn;
    show(element('rail'), signIn);
    element('menu').classList.toggle('no-rail', !signIn);
    void this.load();
  }

  see(onMenu: boolean): void {
    if (onMenu && !this.onMenu) void this.load();
    this.onMenu = onMenu;
  }

  private async load(): Promise<void> {
    if (!this.available) return;
    const asked = ++this.asked;
    const board = await askLeaderboard();
    if (asked !== this.asked) return;
    const rows = board?.rows ?? [];
    const provisional = rows.filter((row) => row.rank === null);
    element('rail-ranked').replaceChildren(...rows.filter((row) => row.rank !== null).map(rowView));
    element('rail-provisional').replaceChildren(...provisional.map(rowView));
    show(element('rail-provisional-title'), provisional.length > 0);
    show(element('rail-rows'), rows.length > 0);
    show(element('leaderboard-open'), rows.length > 0);
    show(element('rail-empty'), board !== null && rows.length === 0);
    show(element('rail-down'), board === null);
    setText(element('rail-problem'), board === null ? DOWN : '');
  }
}

function rowView(row: LeaderboardRow): HTMLElement {
  return el('li', `rail-row${row.you ? ' you' : ''}`, rankCell('span', row), picture(row.picture), nameLine(row), el('b', 'rail-rating', String(row.rating)));
}
