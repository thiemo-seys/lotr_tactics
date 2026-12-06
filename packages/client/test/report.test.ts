import { PROTOCOL_VERSION, findMatchReport, type ErrorInfo, type MatchView } from '@lotr-tactics/server';
import { describe, expect, it } from 'vitest';
import { MAX_REPORTS, ReportGate, canSend, pageReport, type PageInfo } from '../src/report.js';

const PAGE: PageInfo = { url: 'http://localhost:8080/play.html', userAgent: 'Test', width: 1280, height: 720, time: '2026-12-06T10:00:00.000Z' };

describe('page reports', () => {
  it("carry the lobby, the seat, where the game was and the last state from a game, the page's error and no record", () => {
    const state = { stage: 3, round: 2, phase: 'planning', step: { kind: 'planning', ms: 1200 } } as unknown as MatchView;
    const report = pageReport({ source: 'game', version: '0.1.0', page: PAGE, error: new TypeError('No board.'), lobby: 'ABCDE', seat: 3, state, known: { state } });
    expect(report).toMatchObject({
      format: 1,
      version: '0.1.0',
      protocol: PROTOCOL_VERSION,
      source: 'game',
      lobby: 'ABCDE',
      seat: 3,
      at: { stage: 3, round: 2, phase: 'planning', step: 'planning' },
      error: { name: 'TypeError', message: 'No board.', input: null },
      match: null,
      fingerprint: null,
      page: PAGE,
      known: { state },
    });
    expect(report.error!.stack).toContain('No board.');
    // The record is the server's: replay finds none in a page's report alone.
    expect(findMatchReport(report)).toBeNull();
    // Through JSON, as it is sent, it is the same.
    expect(JSON.parse(JSON.stringify(report))).toEqual(report);
  });

  it('say what was thrown when it was no Error, and where the game was only when there is one', () => {
    const report = pageReport({ source: 'play', version: '0.1.0', page: PAGE, error: 'lost' });
    expect(report).toMatchObject({ source: 'play', lobby: null, seat: null, at: null, error: { name: 'Thrown', message: 'lost', stack: null, input: null }, known: null });
  });
});

describe('the report gate', () => {
  it('takes each different error once, up to a few', () => {
    const gate = new ReportGate();
    const error = (message: string, line = 1): ErrorInfo => ({ name: 'Error', message, stack: `Error: ${message}\n    at frame (play.js:${line}:1)` });
    expect(gate.take(error('a'))).toBe(true);
    expect(gate.take(error('a'))).toBe(false);
    expect(gate.take(error('a', 2))).toBe(true);
    for (let i = 0; i < MAX_REPORTS; i++) gate.take(error(`more ${i}`));
    expect(gate.count).toBe(MAX_REPORTS);
    expect(gate.take(error('one too many'))).toBe(false);
  });

  it('sends only from a page served over HTTP', () => {
    expect(canSend('https:')).toBe(true);
    expect(canSend('http:')).toBe(true);
    expect(canSend('file:')).toBe(false);
  });
});
