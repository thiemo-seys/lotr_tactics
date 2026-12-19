import type { MatchView, TestStart } from '@lotr-tactics/server';
import { linkSeed, linkTestStart } from './connection.js';

export const FIRST_GAME_DONE_KEY = 'lotr-tactics-first-game-done';

export interface BotsGame {
  readonly seed: number | null;
  readonly testStart: TestStart | null;
  readonly firstGame: boolean;
}

export function linkedGame(hash: URLSearchParams): BotsGame | null {
  const firstGame = hash.has('first');
  if (!firstGame && !hash.has('bots')) return null;
  return { seed: linkSeed(hash.get('seed')), testStart: linkTestStart(hash), firstGame };
}

export interface AnswerStore {
  get(key: string): string | null;
  set(key: string, value: string): void;
}

export class FirstGameQuestion {
  constructor(private readonly store: AnswerStore | null) {}

  get asks(): boolean {
    return this.store === null || this.store.get(FIRST_GAME_DONE_KEY) === null;
  }

  answer(): void {
    this.store?.set(FIRST_GAME_DONE_KEY, '1');
  }

  see(view: MatchView | null, testStart: boolean): void {
    if (view !== null && view.me.placement !== null && !testStart && this.asks) this.answer();
  }
}
