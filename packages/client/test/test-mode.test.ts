import { describe, expect, it } from 'vitest';
import { linkTestMode, nextSpeed, skipLabel } from '../src/test-mode.js';

const hash = (text: string) => new URLSearchParams(text);

describe('test mode', () => {
  it('is on only in a dev build, for a `#bots` link with `&test`', () => {
    expect(linkTestMode(hash('bots&seed=7&test'), false, true)).toBe(true);
    expect(linkTestMode(hash('bots&test&round=3-2&gold=50'), false, true)).toBe(true);
    expect(linkTestMode(hash('bots&seed=7&test'), true, false)).toBe(false);
    // A `#bots` link without it turns it off, whatever the tab had.
    expect(linkTestMode(hash('bots&seed=7'), true, true)).toBe(false);
    expect(linkTestMode(hash('lobby=ABCDE&test'), false, true)).toBe(false);
  });

  it('stays as the tab had it for a page that rejoins its game', () => {
    expect(linkTestMode(hash(''), true, true)).toBe(true);
    expect(linkTestMode(hash(''), false, true)).toBe(false);
    expect(linkTestMode(hash(''), true, false)).toBe(false);
  });

  it('steps the speed through 1×, 2× and 4×, then back to 1×', () => {
    expect([1, 2, 4].map(nextSpeed)).toEqual([2, 4, 1]);
  });

  it('offers Skip for a fight and for its results, and nothing else', () => {
    expect(skipLabel({ kind: 'results' } as never)).toBe('Skip results');
    expect(skipLabel({ kind: 'fight' } as never)).toBe('Skip fight');
    for (const kind of ['menu', 'lobby', 'planning', 'council', 'waiting', 'over']) expect(skipLabel({ kind } as never)).toBeNull();
  });
});
