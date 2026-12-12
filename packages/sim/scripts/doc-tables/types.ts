export interface Rendered {
  readonly text: string;
  readonly problems?: readonly string[];
}

export interface DocTable {
  readonly id: string;
  readonly from: string;
  render(previous: string): Rendered;
}

export interface Phrase {
  readonly text: string;
  readonly from: string;
}

export function inDocOrder<K>(keys: readonly K[], label: (key: K) => string, previousRows: readonly (readonly string[])[]): K[] {
  const index = new Map(previousRows.map((row, i) => [row[0] ?? '', i]));
  const at = (key: K) => index.get(label(key)) ?? Number.MAX_SAFE_INTEGER;
  return keys
    .map((key, i) => ({ key, i }))
    .sort((a, b) => at(a.key) - at(b.key) || a.i - b.i)
    .map((k) => k.key);
}

export const fixed = (id: string, from: string, render: () => string): DocTable => ({ id, from, render: () => ({ text: render() }) });
