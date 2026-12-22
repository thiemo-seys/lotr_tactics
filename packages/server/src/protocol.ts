import { isGameSeed, type Action } from '@lotr-tactics/sim';
import type { TestStart } from './match.js';
import type { MatchView, RoundRecord } from './view.js';

export const PROTOCOL_VERSION = 3;

export const DEV_BUILD = 'dev';

export type ClientMessage =
  | { readonly type: 'hello'; readonly protocol: number }
  | { readonly type: 'create'; readonly name: string; readonly seed?: string; readonly testStart?: TestStart; readonly firstGame?: boolean }
  | { readonly type: 'join'; readonly code: string; readonly name: string }
  | { readonly type: 'rejoin'; readonly code: string; readonly token: string }
  | { readonly type: 'watchLobbies' }
  | { readonly type: 'setOpen'; readonly open: boolean }
  | { readonly type: 'start' }
  | { readonly type: 'leave' }
  | { readonly type: 'act'; readonly action: Action }
  | { readonly type: 'ready' }
  | { readonly type: 'ping'; readonly id: number };

export interface SeatView {
  readonly kind: 'empty' | 'person' | 'bot';
  readonly name: string;
  readonly account: boolean;
  readonly connected: boolean;
}

export interface LobbyView {
  readonly code: string;
  readonly host: number;
  readonly started: boolean;
  readonly open: boolean;
  readonly practice: boolean;
  readonly gameId: string | null;
  readonly seats: readonly SeatView[];
}

export interface OpenLobby {
  readonly code: string;
  readonly hostName: string;
  readonly hostPicture: string | null;
  readonly people: number;
}

export type ServerMessage =
  | { readonly type: 'welcome'; readonly protocol: number; readonly build: string }
  | { readonly type: 'joined'; readonly code: string; readonly seat: number; readonly token: string }
  | { readonly type: 'lobby'; readonly lobby: LobbyView }
  | { readonly type: 'openLobbies'; readonly lobbies: readonly OpenLobby[] }
  | { readonly type: 'state'; readonly state: MatchView }
  | { readonly type: 'round'; readonly round: RoundRecord }
  | { readonly type: 'left'; readonly reason: string }
  | { readonly type: 'refused'; readonly request: ClientMessage['type'] | 'unknown'; readonly reason: string }
  | { readonly type: 'pong'; readonly id: number };

const MAX_TEXT = 200;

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
      if (data.seed !== undefined && !isSeedText(data.seed)) return null;
      if (data.testStart !== undefined && !isTestStart(data.testStart)) return null;
      if (data.firstGame !== undefined && typeof data.firstGame !== 'boolean') return null;
      return {
        type: 'create',
        name: data.name,
        ...(data.seed === undefined ? {} : { seed: data.seed }),
        ...(data.testStart === undefined ? {} : { testStart: { stage: data.testStart.stage, round: data.testStart.round, gold: data.testStart.gold } }),
        ...(data.firstGame === undefined ? {} : { firstGame: data.firstGame }),
      };
    case 'join':
      return isText(data.code) && isText(data.name) ? { type: 'join', code: data.code, name: data.name } : null;
    case 'rejoin':
      return isText(data.code) && isText(data.token) ? { type: 'rejoin', code: data.code, token: data.token } : null;
    case 'setOpen':
      return typeof data.open === 'boolean' ? { type: 'setOpen', open: data.open } : null;
    case 'watchLobbies':
    case 'start':
    case 'leave':
    case 'ready':
      return { type: data.type };
    case 'ping':
      return isPingId(data.id) ? { type: 'ping', id: data.id } : null;
    case 'act':
      return isRecord(data.action) && typeof data.action.type === 'string' ? { type: 'act', action: data.action as unknown as Action } : null;
    default:
      return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isSeedText(value: unknown): value is string {
  return typeof value === 'string' && isGameSeed(value);
}

function isPingId(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < 0x100000000;
}

function isTestStart(value: unknown): value is TestStart {
  const whole = (n: unknown, min: number, max: number) => typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max;
  return isRecord(value) && whole(value.stage, 1, 99) && whole(value.round, 1, 99) && whole(value.gold, 0, 9999);
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.length <= MAX_TEXT;
}
