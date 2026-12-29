import { isGameSeed } from '@lotr-tactics/sim';
import { LOBBY, PROTOCOL_VERSION, type ClientMessage, type ServerMessage, type TestStart } from '@lotr-tactics/server';
import { checkVersions, type Versions } from './handshake.js';
import { NetStats, utf8Bytes } from './net-stats.js';
import { keepWithSeat, keptThisVisit, keptWithSeat } from './ui/seat-storage.js';

export interface ConnectionEvents {
  message(message: ServerMessage): void;
  closed(reason: string): void;
  lost?(): void;
}

export interface Connection {
  send(message: ClientMessage): void;
  close(): void;
  readonly net?: NetStats;
  ping?(): void;
  sleep?(): void;
  wake?(): void;
}

export function againstBots(name: string, seed: string | null = null, testStart: TestStart | null = null, firstGame = false): ClientMessage[] {
  return [
    { type: 'create', name, ...(seed === null ? {} : { seed }), ...(testStart === null ? {} : { testStart }), ...(firstGame ? { firstGame } : {}) },
    { type: 'start' },
  ];
}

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

export function linkSeed(text: string | null): string | null {
  return text !== null && isGameSeed(text) ? text : null;
}

export const PAGE_VERSIONS: Versions = { protocol: PROTOCOL_VERSION, build: __BUILD_ID__ };

export interface Seat {
  readonly code: string;
  readonly token: string;
}

const SEAT_KEY = 'lotr-tactics-seat';
const TEST_MODE_KEY = 'lotr-tactics-test-mode';
const RELOADED_KEY = 'lotr-tactics-reloaded-for';
const UPDATED_KEY = 'lotr-tactics-updated';

const RETRY_SECONDS = [1, 2, 4, 8];
const ANSWER_MS = 2000;

export function savedSeat(linkedLobby: string | null = null): Seat | null {
  const thisVisit = seatOf(keptThisVisit(SEAT_KEY));
  if (thisVisit !== null) return thisVisit;
  const earlier = seatOf(keptWithSeat(SEAT_KEY)[0] ?? null);
  return linkedLobby === null || earlier?.code === linkedLobby ? earlier : null;
}

function seatOf(text: string | null): Seat | null {
  try {
    return text === null ? null : (JSON.parse(text) as Seat);
  } catch {
    return null;
  }
}

export function savedTestMode(): boolean {
  try {
    return sessionStorage.getItem(TEST_MODE_KEY) !== null;
  } catch {
    return false;
  }
}

export function saveTestMode(on: boolean): void {
  try {
    if (on) sessionStorage.setItem(TEST_MODE_KEY, '1');
    else sessionStorage.removeItem(TEST_MODE_KEY);
  } catch {}
}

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
  } catch {}
}

export interface SocketOptions {
  readonly page?: Versions;
  readonly reload?: () => void;
  readonly hidden?: () => boolean;
}

export function socketUrl(): string {
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
}

export class SocketConnection implements Connection {
  private socket: WebSocket | null = null;
  private readonly queue: string[] = [];
  private seat: Seat | null = null;
  private fromEarlierVisit = false;
  private retries = 0;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private lostAt: number | null = null;
  private openedAt = 0;
  private heard = false;
  private connected = false;
  private closing = false;
  private welcomed = false;
  private readonly page: Versions;
  private readonly reload: () => void;
  private readonly hidden: () => boolean;
  readonly net = new NetStats();

  constructor(
    private readonly url: string,
    private readonly events: ConnectionEvents,
    options: SocketOptions = {},
  ) {
    this.page = options.page ?? PAGE_VERSIONS;
    this.reload = options.reload ?? (() => location.reload());
    this.hidden = options.hidden ?? (() => typeof document !== 'undefined' && document.hidden);
    this.open(false);
  }

  send(message: ClientMessage): void {
    if (this.net.state === 'reconnecting' && (message.type === 'act' || message.type === 'ready')) return;
    const open = this.welcomed && this.socket?.readyState === WebSocket.OPEN;
    if (message.type === 'rejoin') {
      this.seat = { code: message.code, token: message.token };
      this.fromEarlierVisit = keptThisVisit(SEAT_KEY) === null;
      if (!open) return;
    }
    const text = JSON.stringify(message);
    if (open) this.write(this.socket!, text);
    else this.queue.push(text);
  }

  ping(): void {
    if (!this.welcomed || this.socket?.readyState !== WebSocket.OPEN) return;
    this.write(this.socket, JSON.stringify({ type: 'ping', id: this.net.ping(performance.now()) } satisfies ClientMessage));
  }

  close(): void {
    this.setSeat(null);
    this.end();
  }

  sleep(): void {
    if (this.closing || this.seat === null) return;
    this.drop();
    this.lose();
  }

  wake(): void {
    if (this.closing || this.seat === null) return;
    this.retries = 0;
    if (this.lostAt !== null) this.lostAt = performance.now();
    const { socket } = this;
    if (socket?.readyState === WebSocket.CONNECTING && performance.now() - this.openedAt < ANSWER_MS) return;
    if (socket?.readyState !== WebSocket.OPEN) {
      this.reopen();
      return;
    }
    this.heard = false;
    this.ping();
    setTimeout(() => {
      if (!this.heard && socket === this.socket && !this.closing) this.reopen();
    }, ANSWER_MS);
  }

  private end(): void {
    this.closing = true;
    this.net.state = 'closed';
    this.drop();
  }

  private drop(): void {
    clearTimeout(this.retry);
    const { socket } = this;
    this.socket = null;
    this.welcomed = false;
    socket?.close();
  }

  private lose(): void {
    this.net.dropped();
    this.net.state = 'reconnecting';
    this.lostAt ??= performance.now();
    this.events.lost?.();
  }

  private reopen(): void {
    this.drop();
    this.lose();
    this.open(true);
  }

  private write(socket: WebSocket, text: string): void {
    socket.send(text);
    this.net.sent(utf8Bytes(text), performance.now());
  }

  private open(again: boolean): void {
    const socket = new WebSocket(this.url);
    this.socket = socket;
    this.openedAt = performance.now();
    this.welcomed = false;
    socket.addEventListener('open', () => {
      if (socket !== this.socket) return;
      this.connected = true;
      if (again) this.net.reconnects++;
      this.net.state = 'open';
      this.write(socket, JSON.stringify({ type: 'hello', protocol: this.page.protocol } satisfies ClientMessage));
    });
    socket.addEventListener('message', (event) => {
      if (socket !== this.socket) return;
      this.heard = true;
      const text = String(event.data);
      this.net.received(utf8Bytes(text), performance.now());
      const message = JSON.parse(text) as ServerMessage;
      if (message.type === 'pong') {
        this.net.pong(message.id, performance.now());
        return;
      }
      if (message.type === 'welcome') {
        this.welcome(message);
        return;
      }
      if (message.type === 'joined') {
        this.setSeat({ code: message.code, token: message.token });
        this.fromEarlierVisit = false;
        this.retries = 0;
        this.lostAt = null;
      } else if (message.type === 'left') {
        this.setSeat(null);
      } else if (message.type === 'refused' && message.request === 'rejoin') {
        this.setSeat(null);
        this.events.message(this.fromEarlierVisit ? { ...message, reason: '' } : message);
        return;
      }
      this.events.message(message);
    });
    socket.addEventListener('close', () => {
      if (socket !== this.socket) return;
      if (this.seat !== null && this.mayRetry()) {
        this.lose();
        if (this.hidden() && this.retries >= RETRY_SECONDS.length) return;
        const seconds = RETRY_SECONDS[Math.min(this.retries++, RETRY_SECONDS.length - 1)]!;
        this.retry = setTimeout(() => this.open(true), seconds * 1000);
        return;
      }
      this.net.dropped();
      this.end();
      this.events.closed(
        this.connected
          ? 'Lost the connection to the game server.'
          : "Can't reach the game server. Every game needs it running: pnpm dev or pnpm start.",
      );
    });
  }

  private mayRetry(): boolean {
    if (!this.connected) return this.retries < RETRY_SECONDS.length;
    return this.hidden() || this.lostAt === null || performance.now() - this.lostAt < LOBBY.waitSeconds * 1000;
  }

  private welcome(server: Versions): void {
    let check = checkVersions(this.page, server, storedText(RELOADED_KEY));
    if (check.kind === 'reload') {
      storeText(RELOADED_KEY, server.build);
      if (storedText(RELOADED_KEY) === server.build) {
        storeText(UPDATED_KEY, server.build);
        this.end();
        this.reload();
        return;
      }
      check = checkVersions(this.page, server, server.build);
    }
    if (check.kind === 'refused') {
      this.close();
      this.events.closed(check.reason);
      return;
    }
    this.welcomed = true;
    const socket = this.socket!;
    if (this.seat !== null) this.write(socket, JSON.stringify({ type: 'rejoin', ...this.seat }));
    for (const text of this.queue.splice(0)) this.write(socket, text);
  }

  private setSeat(seat: Seat | null): void {
    this.seat = seat;
    keepWithSeat(SEAT_KEY, seat === null ? null : JSON.stringify(seat));
  }
}
