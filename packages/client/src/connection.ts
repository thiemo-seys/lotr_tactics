import { PROTOCOL_VERSION, type ClientMessage, type ServerMessage, type TestStart } from '@lotr-tactics/server';
import { checkVersions, type Versions } from './handshake.js';
import { NetStats, utf8Bytes } from './net-stats.js';

export interface ConnectionEvents {
  message(message: ServerMessage): void;
  closed(reason: string): void;
}

export interface Connection {
  send(message: ClientMessage): void;
  close(): void;
  readonly net?: NetStats;
  ping?(): void;
}

export function againstBots(name: string, seed: number | null = null, testStart: TestStart | null = null, firstGame = false): ClientMessage[] {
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

export function linkSeed(text: string | null): number | null {
  if (text === null || !/^\d+$/.test(text)) return null;
  const seed = Number(text);
  return seed < 0x100000000 ? seed : null;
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
  } catch {}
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
}

export function socketUrl(): string {
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
}

export class SocketConnection implements Connection {
  private socket: WebSocket | null = null;
  private readonly queue: string[] = [];
  private seat: Seat | null = savedSeat();
  private retries = 0;
  private connected = false;
  private closing = false;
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
    if (!this.welcomed || this.socket?.readyState !== WebSocket.OPEN) return;
    this.write(this.socket, JSON.stringify({ type: 'ping', id: this.net.ping(performance.now()) } satisfies ClientMessage));
  }

  close(): void {
    this.closing = true;
    this.net.state = 'closed';
    this.setSeat(null);
    this.socket?.close();
  }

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

  private welcome(socket: WebSocket, server: Versions, rejoin: boolean): void {
    let check = checkVersions(this.page, server, storedText(RELOADED_KEY));
    if (check.kind === 'reload') {
      storeText(RELOADED_KEY, server.build);
      if (storedText(RELOADED_KEY) === server.build) {
        storeText(UPDATED_KEY, server.build);
        this.closing = true;
        this.net.state = 'closed';
        socket.close();
        this.reload();
        return;
      }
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
