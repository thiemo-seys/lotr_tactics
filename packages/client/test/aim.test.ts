import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AIM_YAWS, aimOf } from '../src/aim.js';

const UNITS_DIR = new URL('../art/units/', import.meta.url);

function scriptAim(name: string): number | null {
  const match = /^AIM_YAW = (-?\d+(?:\.\d+)?)/m.exec(readFileSync(new URL(`${name}.py`, UNITS_DIR), 'utf8'));
  return match === null ? null : Number(match[1]);
}

const SCRIPTS = readdirSync(UNITS_DIR)
  .filter((file) => file.endsWith('.py'))
  .map((file) => file.slice(0, -3));

describe('AIM_YAWS', () => {
  it("holds each 1★ model's AIM_YAW from its script, and it for its gear and book models, which stand as it does, unless theirs gives one", () => {
    const expected: Record<string, number> = {};
    for (const name of SCRIPTS) {
      if (/-[23]$/.test(name)) continue;
      const aim = scriptAim(name);
      if (aim === null) continue;
      expected[name] = aim;
      for (const level of [`${name}-2`, `${name}-3`]) if (SCRIPTS.includes(level)) expected[level] = scriptAim(level) ?? aim;
    }
    expect(Object.keys(expected).length).toBeGreaterThan(0);
    expect(AIM_YAWS).toEqual(expected);
  });

  it('is in radians, and 0 for a model that shoots straight ahead', () => {
    expect(aimOf('legolas')).toBeCloseTo((50 * Math.PI) / 180);
    expect(aimOf('gimli')).toBe(0);
  });
});
