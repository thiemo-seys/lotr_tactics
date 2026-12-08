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

  it('shows units the latest version in CHANGELOG.md adds', () => {
    const latest = CHANGELOG.slice(CHANGELOG.indexOf('\n## 0.'), CHANGELOG.indexOf('\n## 0.', CHANGELOG.indexOf('\n## 0.') + 1));
    for (const id of NEW_UNITS) {
      const name = UNITS[id].name.replace(/^The /i, '');
      expect(latest.split('\n').some((line) => line.startsWith('- **New**') && line.includes(`${name} (`)), UNITS[id].name).toBe(true);
    }
  });

  it('gives each its name, cost and traits, its origin first', () => {
    expect(newUnits(['olog-hai'])).toEqual([{ id: 'olog-hai', name: 'Olog-hai', cost: 4, traits: ['Mordor', 'Guardian'] }]);
    expect(newUnits(['arwen'])[0]!.traits).toEqual(['Elf', 'Rider', 'Sage']);
  });
});
