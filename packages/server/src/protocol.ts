// Messages between clients and the server (docs/server-spec.md section 8).

import type { Action } from '@lotr-tactics/sim';
import type { TestStart } from './match.js';
import type { MatchView, RoundRecord } from './view.js';

/**
 * The protocol's version, separate from the game's. It goes up by one with the first change after a game release
 * that a client and a server built from either side of it would disagree on, listed in `PROTOCOL-CHANGELOG.md`.
 * A client says it in `hello`, and the server refuses a connection whose version isn't its own (docs/server-spec.md section 8).
 */
export const PROTOCOL_VERSION = 2;

/**
 * The build id of a client run by the Vite dev server, and of a server with no client build to serve: builds
 * are compared only when neither is this (docs/server-spec.md section 8).
 */
export const DEV_BUILD = 'dev';

export type ClientMessage =
  /** The first message on each connection. Its shape never changes, so every version can read it. */
  | { readonly type: 'hello'; readonly protocol: number }
  /**
   * `seed` chooses the game's seed, and `testStart` starts it at a later round, on a server that takes
   * chosen seeds (docs/server-spec.md section 9).
   */
  | { readonly type: 'create'; readonly name: string; readonly seed?: number; readonly testStart?: TestStart }
  | { readonly type: 'join'; readonly code: string; readonly name: string }
  | { readonly type: 'rejoin'; readonly code: string; readonly token: string }
  | { readonly type: 'start' }
  | { readonly type: 'leave' }
  | { readonly type: 'act'; readonly action: Action }
  | { readonly type: 'ready' }
  /** Asks for a `pong` with the same id, to time the round trip for the performance stats (docs/server-spec.md section 8). */
  | { readonly type: 'ping'; readonly id: number };

export interface SeatView {
  readonly kind: 'empty' | 'person' | 'bot';
  /** Empty for an empty seat. */
  readonly name: string;
  /** False for bots and empty seats. */
  readonly connected: boolean;
}

export interface LobbyView {
  readonly code: string;
  /** The host's seat. */
  readonly host: number;
  readonly started: boolean;
  /** Every seat, in seat order. */
  readonly seats: readonly SeatView[];
}

export type ServerMessage =
  /**
   * The answer to every `hello`: the server's protocol version, and the build id of the client it serves. Its
   * shape never changes, so every version can read it.
   */
  | { readonly type: 'welcome'; readonly protocol: number; readonly build: string }
  | { readonly type: 'joined'; readonly code: string; readonly seat: number; readonly token: string }
  | { readonly type: 'lobby'; readonly lobby: LobbyView }
  | { readonly type: 'state'; readonly state: MatchView }
  | { readonly type: 'round'; readonly round: RoundRecord }
  | { readonly type: 'left'; readonly reason: string }
  | { readonly type: 'refused'; readonly request: ClientMessage['type'] | 'unknown'; readonly reason: string }
  /** The answer to a `ping`, with its id. */
  | { readonly type: 'pong'; readonly id: number };

/** Longest string accepted in a message. Names are cut shorter later. */
const MAX_TEXT = 200;

/** Reads a message from a client, or returns null if it doesn't match `ClientMessage`. */
export function parseClientMessage(text: string): ClientMessage | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(data)) return null;
  switch (data.type) {
    case 'hello':
      return Number.isSafeInteger(data.protocol) ? { type: 'hello', protocol: data.protocol as number } : null;
    case 'create':
      if (!isText(data.name)) return null;
      if (data.seed !== undefined && !isSeed(data.seed)) return null;
      if (data.testStart !== undefined && !isTestStart(data.testStart)) return null;
      return {
        type: 'create',
        name: data.name,
        ...(data.seed === undefined ? {} : { seed: data.seed }),
        ...(data.testStart === undefined ? {} : { testStart: { stage: data.testStart.stage, round: data.testStart.round, gold: data.testStart.gold } }),
      };
    case 'join':
      return isText(data.code) && isText(data.name) ? { type: 'join', code: data.code, name: data.name } : null;
    case 'rejoin':
      return isText(data.code) && isText(data.token) ? { type: 'rejoin', code: data.code, token: data.token } : null;
    case 'start':
    case 'leave':
    case 'ready':
      return { type: data.type };
    case 'ping':
      // An id is a whole number that fits in 32 bits without a sign, as a seed is.
      return isSeed(data.id) ? { type: 'ping', id: data.id } : null;
    case 'act':
      // The game checks the rest of the action.
      return isRecord(data.action) && typeof data.action.type === 'string' ? { type: 'act', action: data.action as unknown as Action } : null;
    default:
      return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A game seed: a whole number that fits in 32 bits without a sign. */
function isSeed(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < 0x100000000;
}

/** A test start: a stage and a round in it from 1 to 99, and whole gold from 0 to 9999. */
function isTestStart(value: unknown): value is TestStart {
  const whole = (n: unknown, min: number, max: number) => typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max;
  return isRecord(value) && whole(value.stage, 1, 99) && whole(value.round, 1, 99) && whole(value.gold, 0, 9999);
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.length <= MAX_TEXT;
}
