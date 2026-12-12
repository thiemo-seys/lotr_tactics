import { PROTOCOL_VERSION, REPORT_FORMAT, errorInfo, type ErrorInfo, type GameReport, type MatchView, type ReportSource } from '@lotr-tactics/server';

export interface PageInfo {
  readonly url: string;
  readonly userAgent: string;
  readonly width: number;
  readonly height: number;
  readonly time: string;
}

export interface PageReport extends GameReport {
  readonly page: PageInfo;
  readonly known: unknown;
}

export interface ReportParts {
  readonly source: ReportSource;
  readonly version: string;
  readonly page: PageInfo;
  readonly error: unknown;
  readonly lobby?: string | null;
  readonly seat?: number | null;
  readonly state?: MatchView | null;
  readonly known?: unknown;
}

export function pageReport(parts: ReportParts): PageReport {
  const state = parts.state ?? null;
  return {
    format: REPORT_FORMAT,
    version: parts.version,
    protocol: PROTOCOL_VERSION,
    source: parts.source,
    lobby: parts.lobby ?? null,
    seat: parts.seat ?? null,
    at: state === null ? null : { stage: state.stage, round: state.round, phase: state.phase, step: state.step.kind },
    error: { ...errorInfo(parts.error), input: null },
    match: null,
    fingerprint: null,
    page: parts.page,
    known: parts.known ?? null,
  };
}

export const MAX_REPORTS = 5;

export class ReportGate {
  private readonly seen = new Set<string>();

  take(error: ErrorInfo): boolean {
    const key = `${error.name}: ${error.message} @ ${firstFrame(error.stack)}`;
    if (this.seen.has(key) || this.seen.size >= MAX_REPORTS) return false;
    this.seen.add(key);
    return true;
  }

  get count(): number {
    return this.seen.size;
  }
}

function firstFrame(stack: string | null): string {
  if (stack === null) return '';
  return stack.split('\n').find((line) => /^\s*at\s|@/.test(line))?.trim() ?? '';
}

export type Sending = 'sending' | 'sent' | 'unsent';

export function canSend(protocol: string): boolean {
  return protocol === 'http:' || protocol === 'https:';
}
