// The Node server: HTTP for the built client and WebSockets for games (docs/server-spec.md section 9).

import { randomInt, randomUUID } from 'node:crypto';
import { createReadStream, readFileSync, statSync, type Stats } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, resolve, sep } from 'node:path';
import { performance } from 'node:perf_hooks';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { WebSocketServer, type WebSocket } from 'ws';
import { SERVER } from './config.js';
import type { Host } from './host.js';
import { Lobbies } from './lobbies.js';
import type { Client } from './lobby.js';
import { SILENT, type LogEntry, type Logger } from './log.js';
import { DEV_BUILD } from './protocol.js';
import { parseClientReport } from './report.js';
import { originAllowed, securityHeaders } from './security.js';

/** 2⁴⁸ − 1, the widest range `crypto.randomInt` takes. */
const RANDOM_RANGE = 0xffffffffffff;

export const nodeHost: Host = {
  now: () => performance.now(),
  random: () => randomInt(RANDOM_RANGE) / RANDOM_RANGE,
  token: () => randomUUID(),
};

export interface ServerOptions {
  /** 0 picks a free port. */
  readonly port: number;
  /** The built client to serve, or null to serve no files. Its `build.json` names its build. */
  readonly clientDir: string | null;
  /** Whether a lobby's creator may choose its game's seed, for development. Off by default. */
  readonly chosenSeeds?: boolean;
  /**
   * Origins, besides the page's own, whose pages may open a WebSocket, as `parseAllowedOrigins` gives
   * them from `ALLOWED_ORIGINS`. None by default.
   */
  readonly allowedOrigins?: readonly string[];
  /** Where the server logs (section 13.2): `jsonLines` in `main.ts`. Nothing by default. */
  readonly log?: Logger;
  /** The game's version, for game reports. */
  readonly version?: string;
}

/** A logger that writes each entry as one line of JSON, with the time first (section 13.2). */
export function jsonLines(write: (line: string) => void): Logger {
  return (entry: LogEntry) => {
    let line: string;
    try {
      line = JSON.stringify({ time: new Date().toISOString(), ...entry });
    } catch (error) {
      line = JSON.stringify({ time: new Date().toISOString(), level: 'error', event: 'log-failed', of: entry.event, error: String(error) });
    }
    write(`${line}\n`);
  };
}

export interface RunningServer {
  readonly port: number;
  readonly lobbies: Lobbies;
  /** Closes every connection and stops the server, which ends every game. */
  close(): Promise<void>;
}

/** The type of each kind of file the built client has; a test checks it covers `packages/client/public/`. */
export const CONTENT_TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.map': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.glb': 'model/gltf-binary',
  '.mp3': 'audio/mpeg',
};

export function startServer(options: ServerOptions): Promise<RunningServer> {
  const log = options.log ?? SILENT;
  const root = options.clientDir === null ? null : resolve(options.clientDir);
  const lobbies = new Lobbies(nodeHost, { chosenSeeds: options.chosenSeeds === true, log, version: options.version, build: buildOf(root) });
  const allowedOrigins = options.allowedOrigins ?? [];
  const reports = new ReportLimit(log);
  const http = createServer((request, response) => {
    for (const [name, value] of Object.entries(securityHeaders(request.headers.host))) response.setHeader(name, value);
    if (requestPath(request.url) === '/report') {
      receiveReport(request, response, lobbies, reports, log);
      return;
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405).end();
      return;
    }
    serveFile(root, request, response);
  });

  const sockets = new WebSocketServer({ noServer: true, maxPayload: SERVER.maxMessageBytes });
  http.on('upgrade', (request, socket, head) => {
    if (requestPath(request.url) !== '/ws') {
      socket.destroy();
      return;
    }
    const { origin, host } = request.headers;
    if (!originAllowed(origin, host, allowedOrigins)) {
      log({ level: 'warn', event: 'websocket-refused', origin: origin ?? null });
      socket.on('error', () => socket.destroy());
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n', () => socket.destroy());
      return;
    }
    sockets.handleUpgrade(request, socket, head, (ws) => connect(ws, lobbies, alive, log));
  });

  // Connections that haven't answered the last ping are dropped.
  const alive = new WeakMap<WebSocket, boolean>();
  const ping = setInterval(() => {
    for (const ws of sockets.clients) {
      if (alive.get(ws) !== true) {
        ws.terminate();
        continue;
      }
      alive.set(ws, false);
      ws.ping();
    }
  }, SERVER.pingSeconds * 1000);
  const update = setInterval(() => lobbies.update(), SERVER.updateSeconds * 1000);

  const close = async () => {
    clearInterval(ping);
    clearInterval(update);
    reports.stop();
    for (const ws of sockets.clients) ws.terminate();
    sockets.close();
    await new Promise<void>((done) => http.close(() => done()));
  };

  return new Promise((done) => {
    http.listen(options.port, () => done({ port: (http.address() as AddressInfo).port, lobbies, close }));
  });
}

/**
 * A request's path, without its query, or null for a target that isn't a URL path. Node's parser
 * lets through targets such as `//[`, which `URL` throws on, so this never throws (section 9).
 */
export function requestPath(url: string | undefined): string | null {
  try {
    return new URL(url ?? '/', 'http://host').pathname;
  } catch {
    return null;
  }
}

/** Numbers for connections in the logs, which never name their addresses. */
let connections = 0;

function connect(ws: WebSocket, lobbies: Lobbies, alive: WeakMap<WebSocket, boolean>, log: Logger): void {
  const id = ++connections;
  const opened = performance.now();
  const client: Client = {
    id,
    send: (message) => {
      if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(message));
    },
  };
  log({ level: 'info', event: 'connection-opened', connection: id });
  alive.set(ws, true);
  let windowStart = performance.now();
  let messages = 0;
  ws.on('pong', () => alive.set(ws, true));
  ws.on('message', (data, isBinary) => {
    const now = performance.now();
    if (now - windowStart >= SERVER.rateSeconds * 1000) {
      windowStart = now;
      messages = 0;
    }
    if (++messages > SERVER.rateMessages) {
      if (messages === SERVER.rateMessages + 1) log({ level: 'warn', event: 'too-many-messages', connection: id });
      ws.close(1008, 'Too many messages');
      return;
    }
    lobbies.receive(client, isBinary ? '' : String(data));
  });
  ws.on('close', (code) => {
    log({ level: 'info', event: 'connection-closed', connection: id, code, ms: Math.round(performance.now() - opened) });
    lobbies.disconnect(client);
  });
  ws.on('error', (error) => {
    log({ level: 'warn', event: 'connection-error', connection: id, message: error.message });
    ws.terminate();
  });
}

/** The time and a timer, for `ReportLimit`; tests pass their own. */
export interface LimitClock {
  now(): number;
  /** Calls `run` once, `ms` from now, without keeping the process alive; returns what cancels it. */
  later(ms: number, run: () => void): () => void;
}

const nodeClock: LimitClock = {
  now: () => performance.now(),
  later: (ms, run) => {
    const timer = setTimeout(run, ms);
    timer.unref();
    return () => clearTimeout(timer);
  },
};

/**
 * How many reports have come in the current window, everyone's together (section 13.3). The
 * first report it turns away in a window sets a timer for the window's end, which logs how many
 * it turned away in that window, so a flood that stops is logged too.
 */
export class ReportLimit {
  private windowStart: number;
  private taken = 0;
  private turnedAway = 0;
  private cancel: (() => void) | null = null;
  /** The lobbies whose game's record has gone with a report this window. */
  private readonly recordedLobbies = new Set<string>();

  constructor(
    private readonly log: Logger,
    private readonly clock: LimitClock = nodeClock,
  ) {
    this.windowStart = clock.now();
  }

  /** Whether another report may come in now. */
  take(): boolean {
    const now = this.clock.now();
    if (now - this.windowStart >= SERVER.reportSeconds * 1000) {
      // A window that has ended is logged now, if its timer hasn't run yet.
      this.flush();
      this.windowStart = now;
      this.taken = 0;
      this.recordedLobbies.clear();
    }
    if (this.taken >= SERVER.reportsPerWindow) {
      if (this.turnedAway++ === 0) this.cancel = this.clock.later(this.windowStart + SERVER.reportSeconds * 1000 - now, () => this.flush());
      return false;
    }
    this.taken++;
    return true;
  }

  /**
   * Whether the server's own report on a lobby's game, with its record, may go with a report taken
   * now: once for each lobby in a window, so reports naming an open lobby can't fill the log with it.
   */
  mayRecord(lobby: string): boolean {
    return !this.recordedLobbies.has(lobby.trim().toUpperCase());
  }

  /** A lobby's record went with a report: no other report this window takes it. */
  recorded(lobby: string): void {
    this.recordedLobbies.add(lobby.trim().toUpperCase());
  }

  /** Stops the timer, logging nothing more; for the server's `close()`. */
  stop(): void {
    this.cancel?.();
    this.cancel = null;
  }

  /** Logs how many reports the window turned away, if any. */
  private flush(): void {
    this.stop();
    if (this.turnedAway === 0) return;
    this.log({ level: 'warn', event: 'reports-turned-away', count: this.turnedAway, seconds: SERVER.reportSeconds });
    this.turnedAway = 0;
  }
}

/**
 * `POST /report`: a page's error report (section 13.3). It is logged, with the server's own report
 * on the game when it names an online lobby that is still open, once for each lobby in a window. The server's report has the seed,
 * so it goes only to the log, never back to the page.
 */
function receiveReport(request: IncomingMessage, response: ServerResponse, lobbies: Lobbies, limit: ReportLimit, log: Logger): void {
  if (request.method !== 'POST') {
    response.writeHead(405, { allow: 'POST' }).end();
    return;
  }
  if (Number(request.headers['content-length'] ?? 0) > SERVER.maxReportBytes) {
    log({ level: 'warn', event: 'report-refused', reason: 'too large' });
    response.writeHead(413, { connection: 'close' }).end();
    request.destroy();
    return;
  }
  if (!limit.take()) {
    response.writeHead(429, { 'retry-after': String(SERVER.reportSeconds) }).end();
    request.resume();
    return;
  }
  const chunks: Buffer[] = [];
  let size = 0;
  let tooLarge = false;
  request.on('data', (chunk: Buffer) => {
    if (tooLarge) return;
    size += chunk.length;
    if (size > SERVER.maxReportBytes) {
      tooLarge = true;
      log({ level: 'warn', event: 'report-refused', reason: 'too large' });
      response.writeHead(413, { connection: 'close' }).end();
      request.destroy();
      return;
    }
    chunks.push(chunk);
  });
  request.on('end', () => {
    if (tooLarge) return;
    const report = parseClientReport(Buffer.concat(chunks).toString('utf8'));
    if (report === null) {
      log({ level: 'warn', event: 'report-refused', reason: 'not a JSON object' });
      response.writeHead(400).end();
      return;
    }
    const inGame = report.source === 'game' && typeof report.lobby === 'string';
    let server = null;
    try {
      if (inGame && limit.mayRecord(report.lobby as string)) {
        server = lobbies.report(report.lobby as string);
        // A lobby whose game hasn't started has no record to send yet.
        if (server?.match != null) limit.recorded(report.lobby as string);
      }
    } catch {
      // A game too broken to report on: the page's report is logged on its own.
    }
    log({ level: 'error', event: 'client-report', report, server });
    response.writeHead(204).end();
  });
  request.on('error', () => request.destroy());
}

/**
 * The build id of the client in a folder, from the `build.json` its build writes beside it (docs/server-spec.md
 * section 8), or `DEV_BUILD` without one.
 */
export function buildOf(root: string | null): string {
  if (root === null) return DEV_BUILD;
  try {
    const { build } = JSON.parse(readFileSync(join(root, 'build.json'), 'utf8')) as { build?: unknown };
    return typeof build === 'string' && build !== '' ? build : DEV_BUILD;
  } catch {
    return DEV_BUILD;
  }
}

/** The kinds of file sent compressed to a browser that takes gzip: text, and the models and arenas. */
const COMPRESSIBLE: ReadonlySet<string> = new Set(['.html', '.js', '.css', '.json', '.map', '.svg', '.glb', '.webmanifest']);

/** A year, in seconds: how long a browser may keep a file whose URL changes whenever the file does. */
const KEEP_SECONDS = 31_536_000;

const gzipped = promisify(gzip);

/** Each compressed file, made once for the size and time of the file it was made from. */
const compressed = new Map<string, { readonly stamp: string; readonly body: Promise<Buffer> }>();

/**
 * Sends a file of the client (section 9, Caching): for good to a URL that changes whenever its file
 * does, revalidated by its `ETag` or `Last-Modified` otherwise, and gzipped where it is worth it and
 * the browser takes it.
 */
function serveFile(root: string | null, request: IncomingMessage, response: ServerResponse): void {
  const url = request.url ?? '/';
  const found = root === null ? null : filePath(root, url);
  if (found === null) {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff' }).end('Not found');
    return;
  }
  const { file, stats } = found;
  const kind = extname(file);
  const stamp = `${stats.size.toString(36)}-${Math.floor(stats.mtimeMs).toString(36)}`;
  const zip = COMPRESSIBLE.has(kind) && takesGzip(request.headers['accept-encoding']);
  const etag = `"${stamp}${zip ? '-gz' : ''}"`;
  const headers: Record<string, string | number> = {
    'content-type': CONTENT_TYPES[kind] ?? 'application/octet-stream',
    'x-content-type-options': 'nosniff',
    'cache-control': keptForGood(url) ? `public, max-age=${KEEP_SECONDS}, immutable` : 'no-cache',
    etag,
    'last-modified': stats.mtime.toUTCString(),
  };
  if (COMPRESSIBLE.has(kind)) headers.vary = 'Accept-Encoding';
  if (unchanged(request, etag, stats)) {
    response.writeHead(304, headers).end();
    return;
  }
  if (!zip) {
    response.writeHead(200, { ...headers, 'content-length': stats.size });
    createReadStream(file).pipe(response);
    return;
  }
  let entry = compressed.get(file);
  if (entry?.stamp !== stamp) {
    entry = { stamp, body: readFile(file).then((bytes) => gzipped(bytes)) };
    compressed.set(file, entry);
  }
  const { body } = entry;
  body.then(
    (bytes) => response.writeHead(200, { ...headers, 'content-encoding': 'gzip', 'content-length': bytes.length }).end(request.method === 'HEAD' ? undefined : bytes),
    () => {
      compressed.delete(file);
      response.writeHead(500).end();
    },
  );
}

/** Whether a URL changes whenever its file does: Vite's hashed files in `/assets/`, and `public/`'s files with a `?v=` version (the client's assets.ts). */
function keptForGood(url: string): boolean {
  try {
    const { pathname, searchParams } = new URL(url, 'http://host');
    return pathname.startsWith('/assets/') || searchParams.has('v');
  } catch {
    return false;
  }
}

/** Whether an `Accept-Encoding` header takes gzip. */
function takesGzip(header: string | undefined): boolean {
  return (header ?? '').split(',').some((part) => {
    const [name, ...params] = part.split(';').map((piece) => piece.trim().toLowerCase());
    const q = params.find((param) => param.startsWith('q='));
    return name === 'gzip' && (q === undefined || Number(q.slice(2)) > 0);
  });
}

/** Whether the browser's copy is the file as it is: by its `If-None-Match`, or without one, its `If-Modified-Since`. */
function unchanged(request: IncomingMessage, etag: string, stats: Stats): boolean {
  const match = request.headers['if-none-match'];
  if (match !== undefined) return match.split(',').some((tag) => tag.trim().replace(/^W\//, '') === etag || tag.trim() === '*');
  const since = Date.parse(request.headers['if-modified-since'] ?? '');
  return !Number.isNaN(since) && Math.floor(stats.mtimeMs / 1000) * 1000 <= since;
}

/** The file a URL asks for, if it is a file inside the root, with its size and time. */
function filePath(root: string, url: string): { readonly file: string; readonly stats: Stats } | null {
  let path: string;
  try {
    path = decodeURIComponent(new URL(url, 'http://host').pathname);
  } catch {
    return null;
  }
  if (path.endsWith('/')) path += 'index.html';
  const file = resolve(root, `.${path}`);
  if (!file.startsWith(root + sep)) return null;
  try {
    const stats = statSync(file);
    return stats.isFile() ? { file, stats } : null;
  } catch {
    return null;
  }
}
