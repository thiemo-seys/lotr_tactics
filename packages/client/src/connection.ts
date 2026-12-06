// How the play page talks to a game (docs/server-spec.md section 10): a WebSocket to the game
// server, which runs every game, those against bots too. No Three.js and no DOM apart from
// WebSocket and session storage.

import type { ClientMessage, ServerMessage, TestStart } from '@lotr-tactics/server';

export interface ConnectionEvents {
  message(message: ServerMessage): void;
  /** The connection is gone for good, and why. */
  closed(reason: string): void;
}

export interface Connection {
  send(message: ClientMessage): void;
  /** Closes the connection on purpose: no reconnecting, and no `closed` event. */
  close(): void;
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

/** A seat to rejoin: the lobby code and the token from `joined`. */
export interface Seat {
  readonly code: string;
  readonly token: string;
}

const SEAT_KEY = 'lotr-tactics-seat';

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

/** The game server's WebSocket, on the page's own origin. */
export function socketUrl(): string {
  return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
}

/** A WebSocket to the game server that reconnects and rejoins its seat if the connection drops. */
export class SocketConnection implements Connection {
  private socket: WebSocket | null = null;
  /** Messages sent while connecting. */
  private readonly queue: string[] = [];
  private seat: Seat | null = savedSeat();
  private retries = 0;
  private connected = false;
  private closing = false;

  constructor(
    private readonly url: string,
    private readonly events: ConnectionEvents,
  ) {
    this.open(false);
  }

  send(message: ClientMessage): void {
    const text = JSON.stringify(message);
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(text);
    else this.queue.push(text);
  }

  close(): void {
    this.closing = true;
    this.setSeat(null);
    this.socket?.close();
  }

  private open(rejoin: boolean): void {
    const socket = new WebSocket(this.url);
    this.socket = socket;
    socket.addEventListener('open', () => {
      this.connected = true;
      if (rejoin && this.seat !== null) socket.send(JSON.stringify({ type: 'rejoin', ...this.seat }));
      for (const text of this.queue.splice(0)) socket.send(text);
    });
    socket.addEventListener('message', (event) => {
      if (this.closing) return;
      const message = JSON.parse(String(event.data)) as ServerMessage;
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
      if (this.seat !== null && this.retries < RETRY_SECONDS.length) {
        setTimeout(() => this.open(true), RETRY_SECONDS[this.retries++]! * 1000);
        return;
      }
      this.closing = true;
      this.events.closed(
        this.connected
          ? 'Lost the connection to the game server.'
          : "Can't reach the game server. Every game needs it running: pnpm dev or pnpm start.",
      );
    });
  }

  private setSeat(seat: Seat | null): void {
    this.seat = seat;
    saveSeat(seat);
  }
}
