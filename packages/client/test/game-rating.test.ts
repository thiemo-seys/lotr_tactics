import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameRatings } from '../src/play/game-rating.js';

const RATED = { rating: 1532, change: 32, provisional: false };
const answer = vi.fn<(url: string) => Promise<Response>>();
const missing = () => Promise.resolve(new Response(null, { status: 404 }));
const rated = () => Promise.resolve(Response.json(RATED));

beforeEach(() => {
  vi.useFakeTimers();
  answer.mockReset().mockImplementation(missing);
  vi.stubGlobal('fetch', answer);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("asking for a game's rating (ratings-spec section 6)", () => {
  it('asks 5 times within 16 seconds, then gives up', async () => {
    const ratings = new GameRatings();
    expect(ratings.of('a', true, true)).toBeNull();
    await vi.advanceTimersByTimeAsync(16_000);
    expect(answer.mock.calls).toEqual(Array.from({ length: 5 }, () => ['/api/account/games/a/rating']));
    await vi.advanceTimersByTimeAsync(60_000);
    ratings.of('a', true, true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(answer).toHaveBeenCalledTimes(5);
  });

  it('stops at the first answer, and tries again after a failed request', async () => {
    const ratings = new GameRatings();
    answer.mockImplementationOnce(() => Promise.reject(new TypeError('offline'))).mockImplementationOnce(rated);
    ratings.of('a', true, true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(ratings.of('a', true, true)).toEqual(RATED);
    expect(answer).toHaveBeenCalledTimes(2);
  });

  it("asks only once the game is over and the seat is the account's, as after adding the game to it", async () => {
    const ratings = new GameRatings();
    answer.mockImplementation(rated);
    for (const [id, finished, yours] of [[null, true, true], ['a', false, true], ['a', true, false]] as const) expect(ratings.of(id, finished, yours)).toBeNull();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(answer).not.toHaveBeenCalled();
    ratings.of('a', true, true);
    await vi.advanceTimersByTimeAsync(1000);
    expect(ratings.of('a', true, true)).toEqual(RATED);
  });

  it("never shows one game's rating for the next", async () => {
    const ratings = new GameRatings();
    let late: (response: Response) => void = () => {};
    answer.mockImplementationOnce(() => new Promise((done) => (late = done)));
    ratings.of('a', true, true);
    await vi.advanceTimersByTimeAsync(1000);
    expect(ratings.of('b', true, true)).toBeNull();
    late(Response.json(RATED));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(ratings.of('b', true, true)).toBeNull();
  });
});
