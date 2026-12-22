import { NOT_RATED } from '@lotr-tactics/server';
import { describe, expect, it } from 'vitest';
import { ratingWords, rowCells } from '../src/rating-words.js';

describe("a game's rating on the end screen (ratings-spec section 6)", () => {
  it('has the new rating and the change with its sign, and says when it is provisional', () => {
    expect(ratingWords({ rating: 1532, change: 32, provisional: false })).toBe('Rating 1532 (+32)');
    expect(ratingWords({ rating: 1480, change: -20, provisional: true })).toBe('Rating 1480 (−20) · Provisional');
    expect(ratingWords({ rating: 1500, change: 0, provisional: false })).toBe('Rating 1500 (±0)');
  });

  it('says why a game was not rated, for every reason', () => {
    const words = NOT_RATED.map((notRated) => ratingWords({ notRated }));
    expect(new Set(words).size).toBe(NOT_RATED.length);
    for (const text of words) expect(text).toMatch(/^Not rated: \w/);
  });
});

describe('the leaderboard (ratings-spec section 4)', () => {
  it('has a dash for a provisional player and the average place to a tenth', () => {
    const row = { rank: null, name: 'Sam', picture: 'sam', you: false, rating: 1693, averagePlace: (5 + 1 + 1) / 3, wins: 2, games: 3 };
    expect(rowCells(row)).toEqual(['–', '1693', '2.3', '2', '3']);
    expect(rowCells({ ...row, rank: 1 })[0]).toBe('1');
  });
});
