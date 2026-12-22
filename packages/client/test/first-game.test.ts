import type { MatchView } from '@lotr-tactics/server';
import { describe, expect, it } from 'vitest';
import { againstBots } from '../src/connection.js';
import { FIRST_GAME_DONE_KEY, FirstGameQuestion, linkedGame, type AnswerStore } from '../src/first-game.js';
import { PlayFlow } from '../src/flow.js';
import { linkTestMode } from '../src/test-mode.js';
import { ServerGame, flush } from './server-game.js';

function memoryStore(): AnswerStore & { readonly data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, get: (key) => data.get(key) ?? null, set: (key, value) => void data.set(key, value) };
}

const placed = (placement: number | null) => ({ me: { placement } }) as unknown as MatchView;

describe('the first game: starting one (game-spec 12.19, server-spec 10)', () => {
  it('asks "First game?" on Play until Normal game is chosen', () => {
    const store = memoryStore();
    const question = new FirstGameQuestion(store);
    expect(question.asks).toBe(true);
    question.see(placed(null), false);
    expect(question.asks).toBe(true);
    question.answer();
    expect([question.asks, store.data.get(FIRST_GAME_DONE_KEY)]).toEqual([false, '1']);
    expect(new FirstGameQuestion(store).asks).toBe(false);
  });

  it('stops asking once a final place is remembered from any game but a test start', () => {
    const store = memoryStore();
    const question = new FirstGameQuestion(store);
    question.see(placed(4), true);
    expect(question.asks).toBe(true);
    question.see(null, false);
    expect(question.asks).toBe(true);
    question.see(placed(4), false);
    expect(question.asks).toBe(false);
  });

  it('asks every time without local storage', () => {
    const question = new FirstGameQuestion(null);
    question.answer();
    question.see(placed(1), false);
    expect(question.asks).toBe(true);
  });

  it('starts one from #first, with the seed, test start and test mode #bots takes, and a normal game from #bots', () => {
    const hash = (text: string) => new URLSearchParams(text);
    expect(linkedGame(hash('first'))).toEqual({ seed: null, testStart: null, firstGame: true });
    expect(linkedGame(hash('first&seed=7&round=3-2&gold=50'))).toEqual({ seed: '7', testStart: { stage: 3, round: 2, gold: 50 }, firstGame: true });
    expect(linkedGame(hash('bots&seed=7'))).toEqual({ seed: '7', testStart: null, firstGame: false });
    expect(linkedGame(hash('lobby=ABCDE'))).toBeNull();
    expect([linkTestMode(hash('first&test'), false, true), linkTestMode(hash('first'), true, true)]).toEqual([true, false]);
    expect(againstBots('Ann', '7', null, true)).toEqual([{ type: 'create', name: 'Ann', seed: '7', firstGame: true }, { type: 'start' }]);
    expect(againstBots('Ann')[0]).toEqual({ type: 'create', name: 'Ann' });
  });

  it("plays a first game on the server from Learn to play's messages: its steps wait, with no time", async () => {
    let view: MatchView | null = null;
    const flow = new PlayFlow({ send: () => {}, fight: () => {}, noFight: () => {}, menu: () => {}, joinable: () => {}, mismatch: () => {} });
    const game = new ServerGame(5, { message: (m) => { flow.receive(m, 0); if (m.type === 'state') view = m.state; }, closed: () => {} }, undefined, true);
    await flush();
    game.close();
    expect([view!.firstGame, view!.step]).toEqual([true, { kind: 'planning', ms: null }]);
    expect([flow.show.kind, flow.secondsLeft(0), flow.timerShare(0)]).toEqual(['planning', null, null]);
  });
});
