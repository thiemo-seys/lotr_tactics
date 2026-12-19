import { RING_OF_POWER_IDS, UNIT_IDS, isGameSeed, type GameState, type Phase } from '@lotr-tactics/sim';
import type { Host } from './host.js';
import { errorInfo, type ErrorInfo } from './log.js';
import { Match, type MatchRecord } from './match.js';
import { PROTOCOL_VERSION } from './protocol.js';
import { fullPlayer, matchView, type StepKind } from './view.js';

export const REPORT_FORMAT = 1;

export type ReportSource = 'server' | 'game' | 'play' | 'viewer';

export interface GamePoint {
  readonly stage: number;
  readonly round: number;
  readonly phase: Phase;
  readonly step: StepKind;
}

export interface ReportedError extends ErrorInfo {
  readonly input: number | null;
}

export interface GameReport {
  readonly format: typeof REPORT_FORMAT;
  readonly version: string;
  readonly protocol: number;
  readonly source: ReportSource;
  readonly lobby: string | null;
  readonly seat: number | null;
  readonly at: GamePoint | null;
  readonly error: ReportedError | null;
  readonly match: MatchRecord | null;
  readonly fingerprint: string | null;
}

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

export function fingerprint(state: GameState): string {
  const view = matchView(state, 0, { kind: 'over', ms: null }, [], false);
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

function fnv(text: string, start: number): string {
  let h = start;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}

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
  readonly played: number;
  readonly error: ErrorInfo | null;
}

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
    ...(record.firstGame === undefined ? {} : { firstGame: record.firstGame }),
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

function checkRecord(record: MatchRecord): void {
  const ok =
    typeof record === 'object' &&
    record !== null &&
    isGameSeed(record.seed) &&
    Array.isArray(record.people) &&
    Array.isArray(record.connected) &&
    (record.testStart === undefined || [record.testStart.stage, record.testStart.round, record.testStart.gold].every(Number.isInteger)) &&
    (record.firstGame === undefined || typeof record.firstGame === 'boolean') &&
    Array.isArray(record.inputs) &&
    record.inputs.every((input) => typeof input === 'object' && input !== null && typeof input.kind === 'string' && typeof input.at === 'number');
  if (!ok) throw new Error('That is not a match record: it needs a seed, people, connected and inputs.');
}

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

export function parseClientReport(text: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
