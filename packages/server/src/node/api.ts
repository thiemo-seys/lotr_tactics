import type { IncomingMessage, ServerResponse } from 'node:http';
import { performance } from 'node:perf_hooks';
import { SERVER } from '../config.js';
import { errorInfo, type Logger } from '../log.js';
import { GAME_KINDS } from '../played-game.js';
import { originAllowed } from '../security.js';
import { parsePageCounts, type StatsAnswer } from '../stats/index.js';
import { passwordGiven } from './password.js';
import { countGames, queryHealth, queryPlay, queryUse, queryVersions, type StatsQuery } from './stats-queries.js';
import type { Storage } from './storage.js';
import type { Sql } from './sql.js';

export interface ApiOptions {
  readonly storage: Storage | null;
  readonly statsPassword: string | null;
  readonly allowedOrigins: readonly string[];
  readonly log: Logger;
}

export interface ServerInfo {
  readonly collects: boolean;
}

export const STATS_PAGE = 'stats.html';
const STATS_QUERIES: Readonly<Record<string, (sql: Sql, query: StatsQuery) => Promise<unknown>>> = {
  '/api/stats/play': queryPlay,
  '/api/stats/use': queryUse,
  '/api/stats/health': queryHealth,
};

export class Api {
  private windowStart = performance.now();
  private taken = 0;

  constructor(private readonly options: ApiOptions) {}

  handles(request: IncomingMessage, response: ServerResponse, path: string | null): boolean {
    if (path === null || !path.startsWith('/api/')) return false;
    this.answer(request, response, path).catch((error: unknown) => {
      this.options.log({ level: 'error', event: 'api-failed', path, error: errorInfo(error) });
      if (response.headersSent) response.destroy();
      else sendStatus(response, 503);
    });
    return true;
  }

  private async answer(request: IncomingMessage, response: ServerResponse, path: string): Promise<void> {
    const method = path === '/api/counts' ? 'POST' : 'GET';
    if (request.method !== method) {
      response.setHeader('allow', method);
      sendStatus(response, 405);
      return;
    }
    if (path === '/api/info') {
      sendJson(response, { collects: this.options.storage !== null } satisfies ServerInfo);
      return;
    }
    if (path === '/api/counts') {
      await this.takeCounts(request, response);
      return;
    }
    const query = STATS_QUERIES[path];
    if (query === undefined) {
      sendStatus(response, 404);
      return;
    }
    if (!this.mayReadStats(request, response)) return;
    const { storage } = this.options;
    const asked = parseStatsQuery(new URL(request.url ?? '/', 'http://host').searchParams);
    if (asked === null) {
      sendStatus(response, 400);
      return;
    }
    if (!storage!.ready) {
      sendStatus(response, 503);
      return;
    }
    const { sql } = storage!;
    const [versions, games, stats] = await Promise.all([queryVersions(sql), countGames(sql, asked, query === queryPlay), query(sql, asked)]);
    sendJson(response, { versions, games, stats } satisfies StatsAnswer<unknown>);
  }

  mayReadStats(request: IncomingMessage, response: ServerResponse): boolean {
    const { storage, statsPassword } = this.options;
    if (storage === null || statsPassword === null) {
      sendStatus(response, 404);
      return false;
    }
    if (passwordGiven(request.headers.authorization, statsPassword)) return true;
    response.setHeader('www-authenticate', 'Basic realm="Statistics", charset="UTF-8"');
    sendStatus(response, 401);
    return false;
  }

  private async takeCounts(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const { storage, allowedOrigins } = this.options;
    if (storage === null) return refuse(request, response, 404);
    if (!originAllowed(request.headers.origin, request.headers.host, allowedOrigins)) return refuse(request, response, 403);
    if (!this.mayCount()) return refuse(request, response, 429);
    const text = await readBody(request, SERVER.maxCountBytes);
    const counts = text === null ? null : parsePageCounts(text);
    if (counts === null) return refuse(request, response, 400);
    storage.count(counts.version, counts.counts);
    sendStatus(response, 204);
  }

  private mayCount(): boolean {
    const now = performance.now();
    if (now - this.windowStart >= SERVER.countSeconds * 1000) {
      this.windowStart = now;
      this.taken = 0;
    }
    return ++this.taken <= SERVER.countsPerWindow;
  }
}

export function parseStatsQuery(params: URLSearchParams): StatsQuery | null {
  const from = params.get('from');
  const to = params.get('to');
  const version = params.get('version');
  const kind = params.get('kind');
  const zone = params.get('zone') ?? 'UTC';
  if (![from, to].every((day) => day === null || isDay(day))) return null;
  if (version !== null && !/^[\w.-]{1,40}$/.test(version)) return null;
  if (kind !== null && !(GAME_KINDS as readonly string[]).includes(kind)) return null;
  return isZone(zone) ? { from, to, version, kind, zone } : null;
}

function isDay(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const day = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(text);
}

function isZone(zone: string): boolean {
  if (!/^[A-Za-z][\w+/-]{0,60}$/.test(zone)) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

function refuse(request: IncomingMessage, response: ServerResponse, status: number): void {
  response.setHeader('connection', 'close');
  sendStatus(response, status);
  request.resume();
}

export function sendStatus(response: ServerResponse, status: number): void {
  response.writeHead(status, { 'cache-control': 'no-store' }).end();
}

export function sendJson(response: ServerResponse, value: unknown): void {
  response.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(value));
}

export async function readBody(request: IncomingMessage, maxBytes: number): Promise<string | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > maxBytes) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}
