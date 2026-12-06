// Game reports: what a bug report carries so the game can be played again to where it went wrong,
// and playing a match's record again (docs/server-spec.md section 13).

import { RING_OF_POWER_IDS, UNIT_IDS, type GameState, type Phase } from '@lotr-tactics/sim';
import type { Host } from './host.js';
import { errorInfo, type ErrorInfo } from './log.js';
import { Match, type MatchRecord } from './match.js';
import { PROTOCOL_VERSION } from './protocol.js';
import { fullPlayer, matchView, type StepKind } from './view.js';

/** The report format's own version, which goes up when its fields change. */
export const REPORT_FORMAT = 1;

/**
 * What made a report: the server's match runner, the play page in a lobby or its game (with other
 * people or against bots), the play page outside a lobby, or the fight viewer.
 */
export type ReportSource = 'server' | 'game' | 'play' | 'viewer';

/** Where a game was when a report was made. */
export interface GamePoint {
  readonly stage: number;
  readonly round: number;
  readonly phase: Phase;
  readonly step: StepKind;
}

export interface ReportedError extends ErrorInfo {
  /**
   * The index in the record's inputs of the input the match was handling when this was thrown, or
   * null if it came from somewhere else, such as the page's own code.
   */
  readonly input: number | null;
}

export interface GameReport {
  readonly format: typeof REPORT_FORMAT;
  /** The game's version, from the root `package.json`. */
  readonly version: string;
  /** `PROTOCOL_VERSION`. */
  readonly protocol: number;
  readonly source: ReportSource;
  /** The lobby's code, or null when there is none to name. */
  readonly lobby: string | null;
  /** The reporting person's seat, or null in a report from the server. */
  readonly seat: number | null;
  /** Where the game was, or null when there is no game. */
  readonly at: GamePoint | null;
  readonly error: ReportedError | null;
  /** What plays the game again: in reports from the server only, since the seed is hidden from the pages. */
  readonly match: MatchRecord | null;
  /** A hash of the game's state when the report was made, which playing the record again reaches. */
  readonly fingerprint: string | null;
}

/** The server's report on a match, with its record. `error` is what the match threw, if it did. */
export function matchReport(match: Match, info: { readonly version: string; readonly lobby: string | null; readonly error?: unknown }): GameReport {
  const { state } = match.game;
  return {
    format: REPORT_FORMAT,
    version: info.version,
    protocol: PROTOCOL_VERSION,
    source: 'server',
    lobby: info.lobby,
    seat: null,
    at: { stage: state.stage, round: state.round, phase: state.phase, step: match.stepKind },
    error: info.error === undefined ? null : { ...errorInfo(info.error), input: match.failedInput },
    match: match.record(),
    fingerprint: fingerprint(state),
  };
}

/**
 * A short hash of everything a game's state shows: the stage, the round and its type, the phase and
 * the turn, every player in full, the Council, the One Ring, the Rings of Power left and the pool.
 * Two games that played the same way have the same.
 */
export function fingerprint(state: GameState): string {
  const view = matchView(state, 0, { kind: 'over', ms: null }, []);
  const text = JSON.stringify({
    stage: state.stage,
    round: state.round,
    type: state.type,
    phase: state.phase,
    turn: state.turn,
    players: state.players.map(fullPlayer),
    council: view.council,
    ring: view.ring,
    supply: RING_OF_POWER_IDS.map((id) => state.ringSupply.count(id)),
    pool: UNIT_IDS.map((id) => state.pool.count(id)),
  });
  return fnv(text, 0x811c9dc5) + fnv(text, 0x050c5d1f);
}

/** FNV-1a, 32 bits, from a given start, as 8 hex digits. */
function fnv(text: string, start: number): string {
  let h = start;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}

/** A host for playing a record again, whose clock reads each input's time as it is played. */
class ReplayHost implements Host {
  time = 0;

  now(): number {
    return this.time;
  }

  random(): number {
    throw new Error('A match never draws from its host, so a replay has nothing to give.');
  }

  token(): string {
    throw new Error('A match never asks its host for tokens.');
  }
}

export interface Replay {
  readonly match: Match;
  /** How many of the record's inputs were played. */
  readonly played: number;
  /** What the input at `played - 1` threw, or null if every input played went through. */
  readonly error: ErrorInfo | null;
}

/**
 * Plays a match's record again, with nobody connected to send to: the first `count` inputs, or all
 * of them. It stops at an input that throws.
 */
export function replayRecord(record: MatchRecord, count = record.inputs.length): Replay {
  checkRecord(record);
  const host = new ReplayHost();
  const match = new Match({
    seed: record.seed,
    people: record.people,
    connected: record.connected,
    host,
    send: () => {},
    ...(record.testStart === undefined ? {} : { testStart: record.testStart }),
  });
  const inputs = record.inputs.slice(0, count);
  for (let i = 0; i < inputs.length; i++) {
    const input = inputs[i]!;
    host.time = input.at;
    try {
      match.replay(input);
    } catch (error) {
      return { match, played: i + 1, error: errorInfo(error) };
    }
  }
  return { match, played: inputs.length, error: null };
}

/** Throws if a record from a file can't be a match's record. */
function checkRecord(record: MatchRecord): void {
  const ok =
    typeof record === 'object' &&
    record !== null &&
    Number.isInteger(record.seed) &&
    Array.isArray(record.people) &&
    Array.isArray(record.connected) &&
    (record.testStart === undefined || [record.testStart.stage, record.testStart.round, record.testStart.gold].every(Number.isInteger)) &&
    Array.isArray(record.inputs) &&
    record.inputs.every((input) => typeof input === 'object' && input !== null && typeof input.kind === 'string' && typeof input.at === 'number');
  if (!ok) throw new Error('That is not a match record: it needs a seed, people, connected and inputs.');
}

/**
 * The report with a match record in a JSON value: a report itself, a server log line that holds one
 * as `report`, or a page's report with the server's own as `server`. Null if there is none. A page's
 * report is never used for its record, which only the server's can be trusted for; the server's takes
 * the seat of the person who sent the page's.
 */
export function findMatchReport(value: unknown): GameReport | null {
  const isReport = (v: unknown): v is GameReport =>
    typeof v === 'object' && v !== null && typeof (v as { match?: unknown }).match === 'object' && (v as { match: object | null }).match !== null && 'inputs' in (v as { match: object }).match;
  if (typeof value !== 'object' || value === null) return null;
  const o = value as Record<string, unknown>;
  if ('server' in o) {
    if (!isReport(o.server)) return null;
    const page = o.report as Record<string, unknown> | null | undefined;
    const seat = typeof page === 'object' && page !== null && Number.isInteger(page.seat) ? (page.seat as number) : null;
    return seat !== null && o.server.seat === null ? { ...o.server, seat } : o.server;
  }
  if (isReport(o)) return o;
  return isReport(o.report) ? o.report : null;
}

/** A page's report from `POST /report`: any JSON object, or null for anything else. */
export function parseClientReport(text: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
