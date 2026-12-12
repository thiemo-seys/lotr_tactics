// What the performance stats count of the play page's connection to the game server
// (docs/viewer-spec.md section 6, Performance stats): messages and bytes each way, and the round
// trip of `ping`. connection.ts counts into it. No DOM, so it can be tested.

/** How far back, in milliseconds, the rates of messages and bytes look. */
export const TRAFFIC_MS = 5000;
/** Round trips kept for their average, best and worst. */
const ROUND_TRIPS = 10;
/** A ping with no answer after this many milliseconds is lost. */
export const PING_LOST_MS = 10_000;

export type LinkState = 'connecting' | 'open' | 'reconnecting' | 'closed';

interface Traffic {
  readonly at: number;
  readonly bytes: number;
  readonly sent: boolean;
}

export interface TrafficRates {
  /** Messages and bytes a second, each way, over the last 5 seconds. */
  readonly sentMessages: number;
  readonly sentBytes: number;
  readonly receivedMessages: number;
  readonly receivedBytes: number;
}

export interface RoundTrips {
  /** The last, average, best and worst of the last 10 round trips, in milliseconds. */
  readonly last: number;
  readonly average: number;
  readonly best: number;
  readonly worst: number;
}

/** How many bytes `text` takes in UTF-8, as it goes over the WebSocket, without encoding it. */
export function utf8Bytes(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    // A surrogate pair is one character of 4 bytes; a lone surrogate is encoded as U+FFFD, of 3.
    else if (code >= 0xd800 && code < 0xdc00 && i + 1 < text.length && (text.charCodeAt(i + 1) & 0xfc00) === 0xdc00) {
      bytes += 4;
      i++;
    } else bytes += 3;
  }
  return bytes;
}

/**
 * A connection's traffic and round trips, counted only while the performance stats are on (`start`
 * and `stop`), and its state, which is always kept.
 */
export class NetStats {
  state: LinkState = 'connecting';
  /** Times the connection has opened again after dropping. */
  reconnects = 0;
  /** Whether traffic and pings are counted: from when the stats are switched on until they are switched off. */
  counting = false;
  /** Totals since the stats were switched on, across reconnects. */
  sentMessages = 0;
  sentBytes = 0;
  receivedMessages = 0;
  receivedBytes = 0;
  /** When the last message came from the server, or null before any. */
  lastReceivedAt: number | null = null;
  private readonly traffic: Traffic[] = [];
  private readonly pings = new Map<number, number>();
  private nextPing = 1;
  private readonly trips: number[] = [];
  private lost = 0;

  /** Starts counting afresh. */
  start(): void {
    this.counting = true;
    this.sentMessages = 0;
    this.sentBytes = 0;
    this.receivedMessages = 0;
    this.receivedBytes = 0;
    this.lastReceivedAt = null;
    this.traffic.length = 0;
    this.pings.clear();
    this.trips.length = 0;
    this.lost = 0;
  }

  /** Stops counting; pings waiting for an answer are forgotten. */
  stop(): void {
    this.counting = false;
    this.pings.clear();
  }

  sent(bytes: number, now: number): void {
    if (!this.counting) return;
    this.sentMessages++;
    this.sentBytes += bytes;
    this.record({ at: now, bytes, sent: true });
  }

  received(bytes: number, now: number): void {
    if (!this.counting) return;
    this.receivedMessages++;
    this.receivedBytes += bytes;
    this.lastReceivedAt = now;
    this.record({ at: now, bytes, sent: false });
  }

  /** A ping sent at `now`: its id, for the `ping` message. */
  ping(now: number): number {
    this.expire(now);
    const id = this.nextPing++;
    this.pings.set(id, now);
    return id;
  }

  /** The answer to ping `id` came at `now`. False for an id not waiting for one, such as a lost ping's. */
  pong(id: number, now: number): boolean {
    const sentAt = this.pings.get(id);
    if (sentAt === undefined) return false;
    this.pings.delete(id);
    this.trips.push(now - sentAt);
    if (this.trips.length > ROUND_TRIPS) this.trips.shift();
    return true;
  }

  /** The connection dropped: pings waiting for an answer are forgotten rather than counted lost. */
  dropped(): void {
    this.pings.clear();
  }

  roundTrips(now: number): RoundTrips | null {
    this.expire(now);
    if (this.trips.length === 0) return null;
    return {
      last: this.trips[this.trips.length - 1]!,
      average: this.trips.reduce((a, b) => a + b, 0) / this.trips.length,
      best: Math.min(...this.trips),
      worst: Math.max(...this.trips),
    };
  }

  /** Pings that had no answer within 10 seconds, whether or not any has had one. */
  lostPings(now: number): number {
    this.expire(now);
    return this.lost;
  }

  rates(now: number): TrafficRates {
    this.prune(now);
    const seconds = TRAFFIC_MS / 1000;
    let sentMessages = 0;
    let sentBytes = 0;
    let receivedMessages = 0;
    let receivedBytes = 0;
    for (const t of this.traffic) {
      if (t.sent) {
        sentMessages++;
        sentBytes += t.bytes;
      } else {
        receivedMessages++;
        receivedBytes += t.bytes;
      }
    }
    return { sentMessages: sentMessages / seconds, sentBytes: sentBytes / seconds, receivedMessages: receivedMessages / seconds, receivedBytes: receivedBytes / seconds };
  }

  private record(traffic: Traffic): void {
    this.traffic.push(traffic);
    this.prune(traffic.at);
  }

  private prune(now: number): void {
    while (this.traffic.length > 0 && this.traffic[0]!.at <= now - TRAFFIC_MS) this.traffic.shift();
  }

  private expire(now: number): void {
    for (const [id, at] of this.pings) {
      if (now - at < PING_LOST_MS) continue;
      this.pings.delete(id);
      this.lost++;
    }
  }
}
