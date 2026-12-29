import { el } from '../ui/dom.js';
import { DAMAGE_COLUMNS, damageText, type DamageColumn, type DamageNumbers } from './damage.js';
import { nothing } from './parts.js';
import { FEW_SEATS, PLACING_COLUMNS, placingText, sorted, type Compared, type Numbers, type PlacingColumn } from './rows.js';

const RISING: ReadonlySet<string> = new Set(['name', 'averagePlace']);

interface Named {
  readonly what: string;
  readonly nameOf: (key: string) => string;
  readonly face?: (key: string) => Node | null;
}

interface ComparedTable<Column extends string, Row> extends Named {
  readonly rows: readonly Compared<Row>[];
  readonly columns: readonly Column[];
  readonly headings: Readonly<Record<Column, string>>;
  readonly textOf: (row: Row | null, column: Column) => string;
  readonly first: Column;
  readonly bar?: Column;
  readonly amount: Column;
}

export interface PlacingTable extends Named {
  readonly rows: readonly Compared[];
}

export function placingTable(table: PlacingTable): HTMLElement {
  return comparedTable<PlacingColumn, NonNullable<Compared['people']>>({
    ...table,
    columns: PLACING_COLUMNS,
    headings: { pickPct: 'Picked', averagePlace: 'Average place', top4Pct: 'Top 4', winPct: 'Wins', count: 'Seats' },
    textOf: placingText,
    first: 'pickPct',
    bar: 'pickPct',
    amount: 'count',
  });
}

export function damageTable(table: Named & { readonly rows: readonly Compared<DamageNumbers>[] }): HTMLElement {
  return comparedTable<DamageColumn, DamageNumbers>({
    ...table,
    columns: DAMAGE_COLUMNS,
    headings: {
      relativeDealt: 'Relative damage',
      dealt: 'Damage a fight',
      sharePct: 'Share of its side',
      relativeTaken: 'Relative damage taken',
      healing: 'Healing and shields a fight',
      averagePlace: 'Average place',
      fights: 'Fights',
    },
    textOf: damageText,
    first: 'relativeDealt',
    amount: 'fights',
  });
}

function comparedTable<Column extends string, Row extends Numbers<Column> & { readonly count: number }>(table: ComparedTable<Column, Row>): HTMLElement {
  const { what, rows, columns, headings, textOf, first, bar, amount, nameOf, face } = table;
  if (rows.length === 0) return nothing('Nobody has played a game to the end with these filters.');
  let by: Column | 'name' = first;
  let descending = true;
  const body = el('tbody');
  const headingCells = (['name', ...columns] as const).map((column) => {
    const button = el('button', '', column === 'name' ? what : headings[column as Column]);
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
  const most = bar === undefined ? 1 : Math.max(...rows.map((row) => row.people?.[bar] ?? 0), 1);

  function shareBar(value: number): HTMLElement {
    const fill = el('i');
    fill.style.width = `${(100 * value) / most}%`;
    return el('span', 'pick-bar', fill);
  }

  function row({ key, people, bots }: Compared<Row>): HTMLElement {
    const name = el('th', '', el('span', 'row-name', face?.(key), el('span', '', nameOf(key))));
    name.scope = 'row';
    const few = (people?.count ?? 0) < FEW_SEATS;
    const cells = columns.map((column) => {
      const beside = column === amount ? (few ? 'few' : '') : textOf(bots, column);
      return el('td', '', column === bar ? shareBar(people?.[column] ?? 0) : null, el('span', 'of-people', textOf(people, column)), el('span', 'of-bots', beside));
    });
    return el('tr', few ? 'few' : '', name, ...cells);
  }

  function render(): void {
    for (const { column, cell } of headingCells) {
      if (column === by) cell.setAttribute('aria-sort', descending ? 'descending' : 'ascending');
      else cell.removeAttribute('aria-sort');
    }
    body.replaceChildren(...sorted(rows, by, descending, nameOf).map(row));
  }

  render();
  return el('div', 'table-scroll', el('table', 'placings', el('thead', '', el('tr', '', ...headingCells.map(({ cell }) => cell))), body));
}
