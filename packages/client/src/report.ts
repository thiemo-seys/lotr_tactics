// Error reports from the pages (docs/server-spec.md section 13.3, docs/game-spec.md section 12,
// Errors): what a page knows when something goes wrong, as a game report, and which errors are worth
// one. No DOM, so it can be tested; ui/error-panel.ts listens for errors and shows the panel.

import { PROTOCOL_VERSION, REPORT_FORMAT, errorInfo, type ErrorInfo, type GameReport, type MatchView, type ReportSource } from '@lotr-tactics/server';

/** The page a report came from, as the browser has it. */
export interface PageInfo {
  readonly url: string;
  readonly userAgent: string;
  /** The page's size, in CSS pixels. */
  readonly width: number;
  readonly height: number;
  /** When the report was made, as an ISO time. */
  readonly time: string;
}

/**
 * A page's report: a game report with the page, and whatever else the page knew. It has no match
 * record: games run on the server, which adds its own report, with the record, in its log.
 */
export interface PageReport extends GameReport {
  readonly page: PageInfo;
  /** For the play page: the step on screen, the last state from the server and the person's fight. For the fight viewer: the fight on screen. */
  readonly known: unknown;
}

export interface ReportParts {
  readonly source: ReportSource;
  readonly version: string;
  readonly page: PageInfo;
  /** What was thrown. */
  readonly error: unknown;
  readonly lobby?: string | null;
  readonly seat?: number | null;
  /** The last state from the server, which says where the game was. */
  readonly state?: MatchView | null;
  readonly known?: unknown;
}

/** Builds a page's report from what it knows. */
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
    // The page's own code threw it, not a match's input.
    error: { ...errorInfo(parts.error), input: null },
    match: null,
    fingerprint: null,
    page: parts.page,
    known: parts.known ?? null,
  };
}

/** The most reports one page makes, so an error in every frame sends a few, not thousands. */
export const MAX_REPORTS = 5;

/**
 * Which errors a page reports: each different one once, by its name, message and the first line
 * of its stack, and no more than `MAX_REPORTS` in all.
 */
export class ReportGate {
  private readonly seen = new Set<string>();

  /** Whether to report this error, which counts it if so. */
  take(error: ErrorInfo): boolean {
    const key = `${error.name}: ${error.message} @ ${firstFrame(error.stack)}`;
    if (this.seen.has(key) || this.seen.size >= MAX_REPORTS) return false;
    this.seen.add(key);
    return true;
  }

  /** How many errors have been reported. */
  get count(): number {
    return this.seen.size;
  }
}

/** The first line of a stack below its message, where the error was thrown. */
function firstFrame(stack: string | null): string {
  if (stack === null) return '';
  return stack.split('\n').find((line) => /^\s*at\s|@/.test(line))?.trim() ?? '';
}

/** What a report's sending has come to, for the panel's line. */
export type Sending = 'sending' | 'sent' | 'unsent';

/** Whether a page at this address can send its report to a game server: one it was served by, over HTTP. */
export function canSend(protocol: string): boolean {
  return protocol === 'http:' || protocol === 'https:';
}
