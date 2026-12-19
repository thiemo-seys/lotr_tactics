import { describe, expect, it } from 'vitest';
import { createRng, createStreamRng, isGameSeed, pickWeighted, randomInt, randomSeed, roll, shuffle } from '../src/rng.js';
import { sha256 } from '../src/sha256.js';

function take(seed: number, count: number): number[] {
  const rng = createRng(seed);
  return Array.from({ length: count }, () => rng());
}

describe('createRng', () => {
  it('matches the reference mulberry32 code in docs/sim-spec.md', () => {
    expect(take(0, 5)).toEqual([
      0.26642920868471265, 0.0003297457005828619, 0.2232720274478197, 0.1462021479383111,
      0.46732782293111086,
    ]);
    expect(take(42, 5)).toEqual([
      0.6011037519201636, 0.44829055899754167, 0.8524657934904099, 0.6697340414393693,
      0.17481389874592423,
    ]);
  });

  it('reads the seed as an unsigned 32-bit integer', () => {
    expect(take(-1, 5)).toEqual(take(0xffffffff, 5));
  });

  it('gives the same sequence for the same seed and a different one for another seed', () => {
    expect(take(1234, 100)).toEqual(take(1234, 100));
    expect(take(1234, 100)).not.toEqual(take(1235, 100));
  });

  it('returns numbers in [0, 1) that average about 0.5', () => {
    const values = take(99, 10_000);
    expect(values.every((v) => v >= 0 && v < 1)).toBe(true);
    const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
    expect(mean).toBeGreaterThan(0.49);
    expect(mean).toBeLessThan(0.51);
  });
});

describe('roll', () => {
  it('succeeds only when the next number is below the chance', () => {
    expect(roll(createRng(42), 0.6011037519201636)).toBe(false);
    expect(roll(createRng(42), 0.6011037519201637)).toBe(true);
  });

  it('never succeeds at chance 0 and always succeeds at chance 1', () => {
    const rng = createRng(5);
    for (let i = 0; i < 1000; i++) {
      expect(roll(rng, 0)).toBe(false);
      expect(roll(rng, 1)).toBe(true);
    }
  });

  it('uses exactly one number per roll', () => {
    const rolled = createRng(7);
    const plain = createRng(7);
    roll(rolled, 0.5);
    plain();
    expect(rolled()).toBe(plain());
  });
});

describe('createStreamRng, game-spec.md section 4', () => {
  const ascii = (text: string) => Array.from(text, (c) => c.charCodeAt(0));
  const words = (text: string) => sha256(ascii(text)).map((word) => word / 2 ** 32);

  it('gives the words of SHA-256 of seed/stream/block, eight numbers to a block', () => {
    const rng = createStreamRng('abc', 2);
    const drawn = Array.from({ length: 10 }, () => rng());
    expect(drawn).toEqual([...words('abc/2/0'), ...words('abc/2/1').slice(0, 2)]);
  });

  it('reads a whole number as its decimal digits', () => {
    const fromNumber = createStreamRng(-7, 0);
    const fromText = createStreamRng('-7', 0);
    for (let i = 0; i < 20; i++) expect(fromNumber()).toBe(fromText());
  });

  it('gives a different sequence for another seed or another stream', () => {
    const take = (seed: number | string, stream: number) => {
      const rng = createStreamRng(seed, stream);
      return Array.from({ length: 16 }, () => rng());
    };
    expect(take(123, 4)).toEqual(take(123, 4));
    expect(take(123, 4)).not.toEqual(take(124, 4));
    expect(take(123, 4)).not.toEqual(take(123, 5));
  });
});

describe('isGameSeed, game-spec.md section 4', () => {
  it('takes safe integers and 1 to 64 letters, digits and hyphens', () => {
    for (const seed of [0, -1, Number.MAX_SAFE_INTEGER, '7', 'abc', 'A-1', '0123456789abcdef0123456789abcdef', 'x'.repeat(64)]) {
      expect(isGameSeed(seed)).toBe(true);
    }
    for (const seed of [1.5, Number.MAX_SAFE_INTEGER + 1, Number.NaN, '', 'x'.repeat(65), 'a b', '7/1', 'é', null, undefined, [7]]) {
      expect(isGameSeed(seed)).toBe(false);
    }
  });
});

describe('randomInt and randomSeed', () => {
  it('cover their range evenly', () => {
    const rng = createRng(8);
    const counts = [0, 0, 0, 0];
    for (let i = 0; i < 8000; i++) counts[randomInt(rng, 4)]!++;
    for (const count of counts) expect(Math.abs(count - 2000)).toBeLessThan(150);
    for (let i = 0; i < 100; i++) {
      const seed = randomSeed(rng);
      expect(Number.isInteger(seed) && seed >= 0 && seed < 2 ** 32).toBe(true);
    }
  });
});

describe('pickWeighted', () => {
  it('picks by weight and never picks a weight of 0', () => {
    const rng = createRng(6);
    const counts = [0, 0, 0];
    for (let i = 0; i < 10_000; i++) counts[pickWeighted(rng, [1, 0, 3])]!++;
    expect(counts[1]).toBe(0);
    expect(Math.abs(counts[0]! - 2500)).toBeLessThan(200);
  });

  it('returns -1 without using a number when every weight is 0', () => {
    const rng = createRng(2);
    const plain = createRng(2);
    expect(pickWeighted(rng, [0, 0])).toBe(-1);
    expect(rng()).toBe(plain());
  });
});

describe('shuffle', () => {
  it('returns a reordered copy with the same items', () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8];
    const shuffled = shuffle(createRng(1), items);
    expect([...shuffled].sort()).toEqual(items);
    expect(shuffled).not.toEqual(items);
    expect(items).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(shuffle(createRng(1), items)).toEqual(shuffled);
  });

  it('puts each item in each position about equally often', () => {
    const rng = createRng(3);
    const firsts = [0, 0, 0, 0];
    for (let i = 0; i < 8000; i++) firsts[shuffle(rng, [0, 1, 2, 3])[0]!]!++;
    for (const count of firsts) expect(Math.abs(count - 2000)).toBeLessThan(150);
  });
});
