// How the play page talks to a game (docs/server-spec.md section 10): a WebSocket to the game
// server, which runs every game, those against bots too. No Three.js and no DOM apart from
// WebSocket and session storage.

import { PROTOCOL_VERSION, type ClientMessage, type ServerMessage, type TestStart } from '@lotr-tactics/server';
import { checkVersions, type Versions } from './handshake.js';
import { NetStats, utf8Bytes } from './net-stats.js';

export interface ConnectionEvents {
  /** A message from the game. The connection answers the handshake's `welcome` itself and doesn't pass it on. */
  message(message: ServerMessage): void;
  /** The connection is gone for good, and why. */
  closed(reason: string): void;
}

export interface Connection {
  send(message: ClientMessage): void;
  /** Closes the connection on purpose: no reconnecting, and no `closed` event. */
  close(): void;
  /** Its traffic and round trips, for the performance stats. */
  readonly net?: NetStats;
  /** Times a round trip to the server, if the connection is open; the answer goes into `net`. */
  ping?(): void;
}

/**
 * The menu's Play against bots: a lobby on the server with the person alone in it, started at once,
 * so bots take the other 7 seats. A seed chooses the game's, and a test start starts it at a later
 * round, on a server that takes chosen seeds.
 */
export function againstBots(name: string, seed: number | null = null, testStart: TestStart | null = null): ClientMessage[] {
  return [
    { type: 'create', name, ...(seed === null ? {} : { seed }), ...(testStart === null ? {} : { testStart }) },
    { type: 'start' },
  ];
}

/**
 * A test start from a link (`docs/game-spec.md` section 12, Test starts), such as
 * `play.html#bots&round=3-2&gold=50`: bots play every seat until round 3-2 begins, then the person
 * gets 50 gold more. Null if the link asks for neither, or asks in a form the server wouldn't take.
 */
export function linkTestStart(hash: URLSearchParams): TestStart | null {
  const round = hash.get('round');
  const gold = hash.get('gold');
  if (round === null && gold === null) return null;
  const at = /^(\d{1,2})-(\d{1,2})$/.exec(round ?? '1-1');
  if (at === null || (gold !== null && !/^\d{1,4}$/.test(gold))) return null;
  const [stage, inStage] = [Number(at[1]), Number(at[2])];
  if (stage < 1 || inStage < 1) return null;
  return { stage, round: inStage, gold: gold === null ? 0 : Number(gold) };
}

/** A game seed from a link, such as the 7 of `play.html#bots&seed=7`, or null for none or one that can't be a seed. */
export function linkSeed(text: string | null): number | null {
  if (text === null || !/^\d+$/.test(text)) return null;
  const seed = Number(text);
  return seed < 0x100000000 ? seed : null;
}

/** This page's protocol version and build. */
export const PAGE_VERSIONS: Versions = { protocol: PROTOCOL_VERSION, build: __BUILD_ID__ };

/** A seat to rejoin: the lobby code and the token from `joined`. */
export interface Seat {
  readonly code: string;
  readonly token: string;
}

const SEAT_KEY = 'lotr-tactics-seat';
/** Set while this tab is in test mode (test-mode.ts). */
const TEST_MODE_KEY = 'lotr-tactics-test-mode';
/** The server build this tab last reloaded for, so it reloads at most once for each. */
const RELOADED_KEY = 'lotr-tactics-reloaded-for';
/** Set as the tab reloads for a new build, and taken when the page opens again. */
const UPDATED_KEY = 'lotr-tactics-updated';

/** Seconds to wait before each attempt to reconnect. */
const RETRY_SECONDS = [1, 2, 4, 8];

/** The seat this tab is in, kept so a reload or a lost connection can rejoin it. */
export function savedSeat(): Seat | null {
  try {
    const text = sessionStorage.getItem(SEAT_KEY);
    return text === null ? null : (JSON.parse(text) as Seat);
  } catch {
    return null;
  }
}

function saveSeat(seat: Seat | null): void {
  try {
    if (seat === null) sessionStorage.removeItem(SEAT_KEY);
    else sessionStorage.setItem(SEAT_KEY, JSON.stringify(seat));
  } catch {
    // Without storage, a reload can't rejoin, but the game still works.
  }
}

/** Whether this tab was last in test mode, so a reload that rejoins its game stays in it. */
export function savedTestMode(): boolean {
  try {
    return sessionStorage.getItem(TEST_MODE_KEY) !== null;
  } catch {
    return false;
  }
}

/** Keeps test mode for this tab, or forgets it. */
export function saveTestMode(on: boolean): void {
  try {
    if (on) sessionStorage.setItem(TEST_MODE_KEY, '1');
    else sessionStorage.removeItem(TEST_MODE_KEY);
  } catch {
    // Without storage, a reload leaves test mode.
  }
}

/**
 * Whether the page has just reloaded to get the server's build. True once: it is cleared as it is
 * read.
 */
export function takeUpdated(): boolean {
  try {
    const updated = sessionStorage.getItem(UPDATED_KEY) !== null;
    sessionStorage.removeItem(UPDATED_KEY);
    return updated;
  } catch {
    return false;
  }
}

function storedText(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function storeText(key: string, text: string): void {
  try {
    sessionStorage.setItem(key, text);
  } catch {
    // Without storage, a reload can't be limited to once, so the page doesn't reload (`SocketConnection.welcome`).
  }
}

export interface SocketOptions {
  /** The page's versions, for tests. */
  readonly page?: Versions;
  /** Reloads the page, for tests. */
  readonly reload?: () => void;
}

/** The game server's WebSocket, on the page's own origin. */
export function socketUrl(): string {
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
}

/**
 * A WebSocket to the game server that reconnects and rejoins its seat if the connection drops. Each
 * connection starts with the handshake: `hello`, then nothing more until the server's `welcome`,
 * whose versions decide whether the page plays, reloads, or goes back to the menu.
 */
export class SocketConnection implements Connection {
  private socket: WebSocket | null = null;
  /** Messages sent before the server's welcome on this connection. */
  private readonly queue: string[] = [];
  private seat: Seat | null = savedSeat();
  private retries = 0;
  private connected = false;
  private closing = false;
  /** Whether the server has welcomed the current socket. */
  private welcomed = false;
  private readonly page: Versions;
  private readonly reload: () => void;
  readonly net = new NetStats();

  constructor(
    private readonly url: string,
    private readonly events: ConnectionEvents,
    options: SocketOptions = {},
  ) {
    this.page = options.page ?? PAGE_VERSIONS;
    this.reload = options.reload ?? (() => location.reload());
    this.open(false);
  }

  send(message: ClientMessage): void {
    const text = JSON.stringify(message);
    if (this.welcomed && this.socket?.readyState === WebSocket.OPEN) this.write(this.socket, text);
    else this.queue.push(text);
  }

  ping(): void {
    // Only on a connection that is open and welcomed, so a ping is never queued and timed late.
    if (!this.welcomed || this.socket?.readyState !== WebSocket.OPEN) return;
    // Timed from now, on the clock its answer is timed by, not from the start of the frame sending it.
    this.write(this.socket, JSON.stringify({ type: 'ping', id: this.net.ping(performance.now()) } satisfies ClientMessage));
  }

  close(): void {
    this.closing = true;
    this.net.state = 'closed';
    this.setSeat(null);
    this.socket?.close();
  }

  /** Sends on `socket`, counting it. */
  private write(socket: WebSocket, text: string): void {
    socket.send(text);
    this.net.sent(utf8Bytes(text), performance.now());
  }

  private open(rejoin: boolean): void {
    const socket = new WebSocket(this.url);
    this.socket = socket;
    this.welcomed = false;
    socket.addEventListener('open', () => {
      this.connected = true;
      if (rejoin) this.net.reconnects++;
      this.net.state = 'open';
      this.write(socket, JSON.stringify({ type: 'hello', protocol: this.page.protocol } satisfies ClientMessage));
    });
    socket.addEventListener('message', (event) => {
      if (this.closing) return;
      const text = String(event.data);
      this.net.received(utf8Bytes(text), performance.now());
      const message = JSON.parse(text) as ServerMessage;
      // A ping's answer is for the stats alone.
      if (message.type === 'pong') {
        this.net.pong(message.id, performance.now());
        return;
      }
      if (message.type === 'welcome') {
        this.welcome(socket, message, rejoin);
        return;
      }
      if (message.type === 'joined') {
        this.setSeat({ code: message.code, token: message.token });
        this.retries = 0;
      } else if (message.type === 'left' || (message.type === 'refused' && message.request === 'rejoin')) {
        this.setSeat(null);
      }
      this.events.message(message);
    });
    socket.addEventListener('close', () => {
      if (this.closing) return;
      this.net.dropped();
      if (this.seat !== null && this.retries < RETRY_SECONDS.length) {
        this.net.state = 'reconnecting';
        setTimeout(() => this.open(true), RETRY_SECONDS[this.retries++]! * 1000);
        return;
      }
      this.closing = true;
      this.net.state = 'closed';
      this.events.closed(
        this.connected
          ? 'Lost the connection to the game server.'
          : "Can't reach the game server. Every game needs it running: pnpm dev or pnpm start.",
      );
    });
  }

  /** The server's answer to `hello`: play on this socket, reload for the server's build, or give up. */
  private welcome(socket: WebSocket, server: Versions, rejoin: boolean): void {
    let check = checkVersions(this.page, server, storedText(RELOADED_KEY));
    if (check.kind === 'reload') {
      storeText(RELOADED_KEY, server.build);
      // Only if storage kept it, so the page can't reload for this build again.
      if (storedText(RELOADED_KEY) === server.build) {
        storeText(UPDATED_KEY, server.build);
        // The seat stays saved, so the reloaded page rejoins it.
        this.closing = true;
        this.net.state = 'closed';
        socket.close();
        this.reload();
        return;
      }
      // Without storage the page doesn't reload, and goes on as one that already has: the protocols decide.
      check = checkVersions(this.page, server, server.build);
    }
    if (check.kind === 'refused') {
      this.closing = true;
      this.net.state = 'closed';
      this.setSeat(null);
      socket.close();
      this.events.closed(check.reason);
      return;
    }
    this.welcomed = true;
    if (rejoin && this.seat !== null) this.write(socket, JSON.stringify({ type: 'rejoin', ...this.seat }));
    for (const text of this.queue.splice(0)) this.write(socket, text);
  }

  private setSeat(seat: Seat | null): void {
    this.seat = seat;
    saveSeat(seat);
  }
}
