/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COMMAND, DOCS, updateDoc, type Doc } from '../scripts/doc-tables/index.js';
import { joinRegions, splitRegions } from '../scripts/doc-tables/markdown.js';
import { SHOP } from '../src/data/economy.js';

// The docs' tables generated from data/ (docs/design.md's header): the docs must be as
// `pnpm docs:tables` writes them, and their hand-written ability text, checked tables and phrases
// must agree with the data.

const ROOT = new URL('../../../', import.meta.url);
const read = (doc: Doc) => readFileSync(new URL(doc.path, ROOT), 'utf8');
const doc = (path: string) => DOCS.find((d) => d.path === path)!;

describe('the docs and the data', () => {
  for (const d of DOCS) {
    it(`${d.path} has the tables the data gives`, () => {
      const result = updateDoc(d, read(d));
      const stale = result.changed.map((id) => {
        const table = d.tables.find((t) => t.id === id)!;
        return `${d.path}: the table ${id} differs from ${table.from}; run \`${COMMAND}\` to regenerate it`;
      });
      expect(stale).toEqual([]);
    });

    it(`${d.path} agrees with the data where it is written by hand`, () => {
      expect(updateDoc(d, read(d)).problems).toEqual([]);
    });
  }
});

describe('generating the tables', () => {
  // Each change is measured against the doc as it is, so these hold while the doc is out of step too.
  const design = doc('docs/design.md');
  const text = read(design);
  const now = updateDoc(design, text);

  it('finds a table that no longer matches the data, and rewrites it', () => {
    const level9 = /^\| 9 \| (\d+) \|/m;
    const stale = text.replace(level9, '| 9 | 1000 |');
    expect(stale).not.toBe(text);
    const result = updateDoc(design, stale);
    expect(result.changed).toContain('levels');
    expect(result.text).toBe(now.text);
  });

  it('keeps hand-written ability text and reports its numbers that differ from the data', () => {
    const stale = text.replace('heals it for 0.8 H', 'heals it for 0.9 H');
    const result = updateDoc(design, stale);
    expect(result.text).toContain('heals it for 0.9 H');
    expect(result.problems).toHaveLength(now.problems.length + 2);
    expect(result.problems).toEqual(
      expect.arrayContaining([
        expect.stringContaining("the ability text for Sam gives 0.9, which the data doesn't have"),
        expect.stringContaining('the ability text for Sam leaves out 0.8 from the data'),
      ]),
    );
  });

  it('reports a phrase in the prose that no longer matches the data', () => {
    const phrase = `A reroll costs ${SHOP.rerollCost} gold.`;
    const stale = text.replace(phrase, `A reroll costs ${SHOP.rerollCost + 1} gold.`);
    expect(updateDoc(design, stale).problems).toEqual(expect.arrayContaining([expect.stringContaining(`should say "${phrase}"`)]));
    expect(now.problems).not.toEqual(expect.arrayContaining([expect.stringContaining(`should say "${phrase}"`)]));
  });

  it('reports a missing, unknown or unclosed marker', () => {
    const renamed = text.replace('<!-- data:pool -->', '<!-- data:pools -->').replace('<!-- /data:pool -->', '<!-- /data:pools -->');
    expect(updateDoc(design, renamed).problems).toEqual(
      expect.arrayContaining([expect.stringContaining('no table is generated for data:pools'), expect.stringContaining('table pool should appear once')]),
    );
    expect(updateDoc(design, text.replace('<!-- /data:pool -->', '')).problems).toEqual([
      expect.stringContaining('data:stages opens inside data:pool'),
    ]);
  });
});

describe('regions', () => {
  it('keeps the text round them and indents a region inside a list item', () => {
    const text = ['- A list item:', '', '  <!-- data:x -->', '', '  | a |', '  |---|', '', '  <!-- /data:x -->', '', 'After.'].join('\n');
    const parts = splitRegions(text);
    expect(parts[1]).toEqual({ id: 'x', indent: '  ', content: '| a |\n|---|' });
    expect(joinRegions(parts, (r) => r.content)).toBe(text);
    expect(joinRegions(parts, () => '| b |\n|---|\n| 1 |')).toBe(text.replace('  | a |\n  |---|', '  | b |\n  |---|\n  | 1 |'));
  });

  it('rejects a marker that closes another region or nothing', () => {
    expect(() => splitRegions('<!-- data:x -->\n<!-- /data:y -->')).toThrow('closes data:x');
    expect(() => splitRegions('<!-- /data:x -->')).toThrow('has no opening marker');
    expect(() => splitRegions('<!-- data:x -->')).toThrow('never closed');
  });
});
