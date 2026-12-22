import { el } from '../ui/dom.js';
import { nothing } from './parts.js';
import { FEW_SEATS, PLACING_COLUMNS, placingText, sorted, type Compared, type PlacingColumn } from './rows.js';

const HEADINGS: Record<PlacingColumn, string> = { pickPct: 'Picked', averagePlace: 'Average place', top4Pct: 'Top 4', winPct: 'Wins', count: 'Seats' };
const RISING: ReadonlySet<string> = new Set(['name', 'averagePlace']);

export interface PlacingTable {
  readonly what: string;
  readonly rows: readonly Compared[];
  readonly nameOf: (key: string) => string;
  readonly face?: (key: string) => Node | null;
}

export function placingTable({ what, rows, nameOf, face }: PlacingTable): HTMLElement {
  if (rows.length === 0) return nothing('Nobody has played a game to the end with these filters.');
  let by: PlacingColumn | 'name' = 'pickPct';
  let descending = true;
  const body = el('tbody');
  const headings = (['name', ...PLACING_COLUMNS] as const).map((column) => {
    const button = el('button', '', column === 'name' ? what : HEADINGS[column]);
    button.type = 'button';
    button.addEventListener('click', () => {
      descending = by === column ? !descending : !RISING.has(column);
      by = column;
      render();
    });
    const cell = el('th', '', button);
    cell.scope = 'col';
    return { column, cell };
  });
  const most = Math.max(...rows.map((row) => row.people?.pickPct ?? 0), 1);

  function row({ key, people, bots }: Compared): HTMLElement {
    const name = el('th', '', el('span', 'row-name', face?.(key), el('span', '', nameOf(key))));
    name.scope = 'row';
    const cells = PLACING_COLUMNS.map((column) => {
      const value = el('span', 'of-people', placingText(people, column));
      if (column === 'count') {
        const few = (people?.count ?? 0) < FEW_SEATS;
        return el('td', '', value, el('span', 'of-bots', few ? 'few' : ''));
      }
      const share = column === 'pickPct' ? el('span', 'pick-bar', el('i')) : null;
      if (share !== null) (share.firstChild as HTMLElement).style.width = `${(100 * (people?.pickPct ?? 0)) / most}%`;
      return el('td', '', share, value, el('span', 'of-bots', placingText(bots, column)));
    });
    return el('tr', (people?.count ?? 0) < FEW_SEATS ? 'few' : '', name, ...cells);
  }

  function render(): void {
    for (const { column, cell } of headings) {
      if (column === by) cell.setAttribute('aria-sort', descending ? 'descending' : 'ascending');
      else cell.removeAttribute('aria-sort');
    }
    body.replaceChildren(...sorted(rows, by, descending, nameOf).map(row));
  }

  render();
  return el('div', 'table-scroll', el('table', 'placings', el('thead', '', el('tr', '', ...headings.map(({ cell }) => cell))), body));
}
