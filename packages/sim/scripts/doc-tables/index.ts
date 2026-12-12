import { DESIGN_TABLES } from './design.js';
import { splitRegions, joinRegions } from './markdown.js';
import { DESIGN_PHRASES, GAME_SPEC_PHRASES, SIM_SPEC_PHRASES } from './phrases.js';
import { GAME_SPEC_TABLES, SIM_SPEC_TABLES } from './specs.js';
import type { DocTable, Phrase } from './types.js';

export const COMMAND = 'pnpm docs:tables';

export interface Doc {
  readonly path: string;
  readonly tables: readonly DocTable[];
  readonly phrases: readonly Phrase[];
}

export const DOCS: readonly Doc[] = [
  { path: 'docs/design.md', tables: DESIGN_TABLES, phrases: DESIGN_PHRASES },
  { path: 'docs/sim-spec.md', tables: SIM_SPEC_TABLES, phrases: SIM_SPEC_PHRASES },
  { path: 'docs/game-spec.md', tables: GAME_SPEC_TABLES, phrases: GAME_SPEC_PHRASES },
];

export interface DocResult {
  readonly text: string;
  readonly changed: readonly string[];
  readonly problems: readonly string[];
}

export function updateDoc(doc: Doc, text: string): DocResult {
  const problems: string[] = [];
  let parts: ReturnType<typeof splitRegions>;
  try {
    parts = splitRegions(text);
  } catch (error) {
    return { text, changed: [], problems: [`${doc.path}: ${(error as Error).message}`] };
  }
  const byId = new Map(doc.tables.map((t) => [t.id, t]));
  const seen = new Map<string, number>();
  const changed: string[] = [];
  const result = joinRegions(parts, (region) => {
    seen.set(region.id, (seen.get(region.id) ?? 0) + 1);
    const table = byId.get(region.id);
    if (!table) {
      problems.push(`${doc.path}: no table is generated for data:${region.id}; it is one of ${[...byId.keys()].join(', ')}`);
      return region.content;
    }
    const rendered = table.render(region.content);
    for (const problem of rendered.problems ?? []) {
      problems.push(`${doc.path}, table ${region.id}: ${problem}. Its numbers come from ${table.from}; fix the text by hand`);
    }
    if (rendered.text !== region.content) changed.push(region.id);
    return rendered.text;
  });
  for (const id of byId.keys()) {
    const count = seen.get(id) ?? 0;
    if (count !== 1) problems.push(`${doc.path}: table ${id} should appear once, between <!-- data:${id} --> and <!-- /data:${id} -->, not ${count} times`);
  }
  for (const phrase of doc.phrases) {
    if (!text.includes(phrase.text)) {
      problems.push(
        `${doc.path} should say "${phrase.text}", from ${phrase.from}. If the data changed, change the doc; ` +
          'if the doc was reworded, change the phrase in packages/sim/scripts/doc-tables/phrases.ts',
      );
    }
  }
  return { text: result, changed, problems };
}
