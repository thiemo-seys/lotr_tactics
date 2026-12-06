// What a generated doc table is.

export interface Rendered {
  /** The region's new content. */
  readonly text: string;
  /** What is wrong in the cells the table keeps from the doc, which only a person can fix. */
  readonly problems?: readonly string[];
}

export interface DocTable {
  /** The id in the doc's `<!-- data:id -->` markers. */
  readonly id: string;
  /** Where its numbers come from, for messages. */
  readonly from: string;
  /** Renders the table. `previous` is the region's content in the doc now, for the cells written by hand. */
  render(previous: string): Rendered;
}

/** A phrase a doc must contain, built from the data, for numbers in prose that no table holds. */
export interface Phrase {
  readonly text: string;
  readonly from: string;
}

/**
 * Keys in the order the doc lists them now, then any it doesn't list in the data's order, so a
 * table with hand-written cells keeps its row order and a new row joins at the end.
 */
export function inDocOrder<K>(keys: readonly K[], label: (key: K) => string, previousRows: readonly (readonly string[])[]): K[] {
  const index = new Map(previousRows.map((row, i) => [row[0] ?? '', i]));
  const at = (key: K) => index.get(label(key)) ?? Number.MAX_SAFE_INTEGER;
  return keys
    .map((key, i) => ({ key, i }))
    .sort((a, b) => at(a.key) - at(b.key) || a.i - b.i)
    .map((k) => k.key);
}

/** A table generated wholly from the data. */
export const fixed = (id: string, from: string, render: () => string): DocTable => ({ id, from, render: () => ({ text: render() }) });
