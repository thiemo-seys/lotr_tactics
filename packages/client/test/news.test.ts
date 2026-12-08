import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { UNITS } from '@lotr-tactics/sim';
import { NEW_UNITS, newUnits } from '../src/news.js';

// The menu's new units (docs/server-spec.md section 10, Menu): the version's new units from
// CHANGELOG.md, each with its name, cost and traits.

const CHANGELOG = readFileSync(new URL('../../../CHANGELOG.md', import.meta.url), 'utf8');

describe('new units', () => {
  it('shows at most 3, each once', () => {
    expect(NEW_UNITS.length).toBeLessThanOrEqual(3);
    expect(new Set(NEW_UNITS).size).toBe(NEW_UNITS.length);
  });

  it('shows units the latest version in CHANGELOG.md adds, in the order it lists them', () => {
    const latest = CHANGELOG.slice(CHANGELOG.indexOf('\n## 0.'), CHANGELOG.indexOf('\n## 0.', CHANGELOG.indexOf('\n## 0.') + 1)).split('\n');
    const lines = NEW_UNITS.map((id) => {
      const name = UNITS[id].name.replace(/^The /i, '');
      const line = latest.findIndex((text) => text.startsWith('- **New**') && text.includes(`${name} (`));
      expect(line, UNITS[id].name).toBeGreaterThanOrEqual(0);
      return line;
    });
    expect(lines).toEqual([...lines].sort((a, b) => a - b));
  });

  it('gives each its name, cost and traits, its origin first', () => {
    expect(newUnits(['olog-hai'])).toEqual([{ id: 'olog-hai', name: 'Olog-hai', cost: 4, traits: ['Mordor', 'Guardian'] }]);
    expect(newUnits(['arwen'])[0]!.traits).toEqual(['Elf', 'Rider', 'Sage']);
  });
});
