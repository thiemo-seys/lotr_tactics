import { existsSync, readFileSync } from 'node:fs';
import { UNITS, type UnitId } from '@lotr-tactics/sim';
import { describe, expect, it } from 'vitest';
import { portraitUrl } from '../src/portraits.js';
import { PENDING, ready } from './pending.js';

const PORTRAITS = new URL('../public/portraits/', import.meta.url);
const SIZE = 384;

function webpSize(file: Buffer): { width: number; height: number } | null {
  if (file.toString('latin1', 0, 4) !== 'RIFF' || file.toString('latin1', 8, 12) !== 'WEBP') return null;
  const chunk = file.toString('latin1', 12, 16);
  if (chunk === 'VP8X') return { width: file.readUIntLE(24, 3) + 1, height: file.readUIntLE(27, 3) + 1 };
  if (chunk === 'VP8 ') return { width: file.readUInt16LE(26) & 0x3fff, height: file.readUInt16LE(28) & 0x3fff };
  if (chunk === 'VP8L') {
    const bits = file.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  return null;
}

describe('portraits', () => {
  it.each(ready(Object.keys(UNITS) as UnitId[], PENDING.portrait))('%s has a square WebP portrait', (id) => {
    const file = new URL(`${id}.webp`, PORTRAITS);
    expect(existsSync(file), `public/portraits/${id}.webp`).toBe(true);
    expect(webpSize(readFileSync(file))).toEqual({ width: SIZE, height: SIZE });
  });

  it('are found by unit id, or not at all for a unit without one', () => {
    expect(portraitUrl('aragorn')).toMatch(/portraits\/aragorn\.webp$/);
    expect(portraitUrl('aragorn', new Set())).toBeNull();
    expect(portraitUrl('frodo', new Set(['frodo']))).toMatch(/portraits\/frodo\.webp$/);
  });
});
