import type { Leaderboard, LeaderboardRow } from '@lotr-tactics/server';
import { medal } from '../players.js';
import { PROVISIONAL, rowCells } from '../rating-words.js';
import { el, icon, setText, show } from '../ui/dom.js';
import { picture } from '../ui/picture.js';
import '../styles/leaderboard.css';

export const DOWN = "The server can't reach the leaderboard right now.";
const NONE = 'No game has counted yet.';
const COLUMNS = 6;

export class LeaderboardScreen {
  private readonly table = document.getElementById('leaderboard-table') as HTMLElement;
  private readonly body = document.getElementById('leaderboard-rows') as HTMLElement;
  private readonly message = document.getElementById('leaderboard-message') as HTMLElement;
  private asked = 0;

  opened(): void {
    show(this.table, false);
    this.say('');
    void this.load();
  }

  private async load(): Promise<void> {
    const asked = ++this.asked;
    const board = await askLeaderboard();
    if (asked !== this.asked) return;
    if (board === null) return this.say(DOWN);
    const { rows } = board;
    if (rows.length === 0) return this.say(NONE);
    const provisional = rows.filter((row) => row.rank === null);
    this.body.replaceChildren(
      ...rows.filter((row) => row.rank !== null).map(rowView),
      ...(provisional.length === 0 ? [] : [heading(), ...provisional.map(rowView)]),
    );
    show(this.table, true);
  }

  private say(text: string): void {
    setText(this.message, text);
    show(this.message, text !== '');
  }
}

function heading(): HTMLElement {
  const cell = el('th', '', PROVISIONAL);
  cell.colSpan = COLUMNS;
  cell.scope = 'rowgroup';
  return el('tr', 'provisional', cell);
}

function rowView(row: LeaderboardRow): HTMLElement {
  const line = nameLine(row);
  line.prepend(picture(row.picture));
  const name = el('th', 'who', line);
  name.scope = 'row';
  return el('tr', row.you ? 'you' : '', rankCell('td', row), name, ...rowCells(row).slice(1).map((text) => el('td', '', text)));
}

export function rankCell(tag: 'td' | 'span', row: LeaderboardRow): HTMLElement {
  const prize = row.rank === null ? null : medal(row.rank);
  const mark = prize === null ? null : icon(row.rank === 1 ? 'trophy' : 'medal');
  return el(tag, `rank${prize === null ? '' : ` medal-${prize}`}`, mark, rowCells(row)[0]!);
}

export function nameLine(row: LeaderboardRow): HTMLElement {
  return el('span', 'who-line', el('span', 'name', row.name), row.you ? el('span', 'you-tag', 'You') : null);
}

export async function askLeaderboard(): Promise<Leaderboard | null> {
  try {
    const response = await fetch('/api/leaderboard');
    return response.ok ? ((await response.json()) as Leaderboard) : null;
  } catch {
    return null;
  }
}
