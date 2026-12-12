// Every lobby on a server: codes, joining, routing messages and closing idle lobbies
// (docs/server-spec.md sections 7 and 8), and what it logs (section 13).

import { LOBBY, SERVER } from './config.js';
import type { Host } from './host.js';
import { SILENT, errorInfo, type Logger } from './log.js';
import { Lobby, type Client } from './lobby.js';
import { DEV_BUILD, PROTOCOL_VERSION, parseClientMessage, type ClientMessage } from './protocol.js';
import type { GameReport } from './report.js';

export interface LobbiesOptions {
  /** The seed for each new lobby's game. By default, a random one from the host. */
  readonly seed?: () => number;
  /**
   * Whether `create` may choose its game's seed, to replay a game's start, and ask for a test start.
   * Off by default, since the seed is hidden information and a test start gives gold
   * (docs/server-spec.md section 9).
   */
  readonly chosenSeeds?: boolean;
  /** Where lobbies and their matches log (section 13.2). Nothing by default. */
  readonly log?: Logger;
  /** The game's version, for game reports. */
  readonly version?: string;
  /** The build id of the client the server serves, sent in `welcome`. By default, `DEV_BUILD`. */
  readonly build?: string;
}

/** What people in a lobby are told when its game breaks. */
export const BROKEN_GAME = 'Something went wrong with this game, and it has ended.';
/** The reason a message is refused when handling it broke something outside a lobby. */
const SERVER_ERROR = 'Something went wrong on the server.';
/** Why a connection that hasn't said `hello` with this protocol version is refused. */
export const OUT_OF_DATE = 'This page is out of date. Reload it to play.';

export class Lobbies {
  private readonly lobbies = new Map<string, Lobby>();
  /** Which lobby updates first, so the games the bots are finishing share the time in turn. */
  private turn = 0;
  /** When each connection created its recent lobbies, oldest first. */
  private readonly creates = new WeakMap<Client, number[]>();
  /** Where each connection that is in a lobby sits. */
  private readonly places = new Map<Client, { readonly lobby: Lobby; readonly seat: number }>();
  private readonly log: Logger;
  private readonly version: string;
  /** The lobby the message being handled created, until a place in it is recorded. */
  private made: Lobby | null = null;
  /** Connections whose last `hello` had this protocol version: the only ones heard. */
  private readonly welcomed = new WeakSet<Client>();

  constructor(
    private readonly host: Host,
    private readonly options: LobbiesOptions = {},
  ) {
    this.log = options.log ?? SILENT;
    this.version = options.version ?? 'unknown';
  }

  /** Open lobbies. */
  get count(): number {
    return this.lobbies.size;
  }

  /**
   * Handles a message from a connection. Anything that isn't allowed is refused with a reason. If
   * handling it throws, the error is logged with a report on the lobby's game, and the lobby closes.
   */
  receive(client: Client, text: string): void {
    const message = parseClientMessage(text);
    // The lobby as the message came, since handling `leave` takes the connection out of it.
    const before = this.places.get(client)?.lobby ?? null;
    // The lobby a `join` or `rejoin` goes into, which the connection has no place in until it returns.
    const named = message?.type === 'join' || message?.type === 'rejoin' ? (this.lobbies.get(message.code.trim().toUpperCase()) ?? null) : null;
    this.made = null;
    let reason: string | null;
    try {
      reason = message === null ? "That message isn't understood." : this.handle(client, message);
    } catch (error) {
      // A lobby the message made, the one it came in, or the one it was going into.
      const lobby = this.places.get(client)?.lobby ?? before ?? named ?? this.made;
      const told = this.fail(lobby, error, `message:${message?.type ?? 'unknown'}`);
      if (told.includes(client)) return;
      // A person who was leaving is no longer a member, so closing the lobby didn't tell them.
      if (before !== null) client.send({ type: 'left', reason: BROKEN_GAME });
      else client.send({ type: 'refused', request: message?.type ?? 'unknown', reason: SERVER_ERROR });
      return;
    }
    if (reason === null) return;
    const place = this.places.get(client);
    this.log({
      level: 'info',
      event: 'refused',
      connection: client.id ?? null,
      lobby: place?.lobby.code ?? null,
      seat: place?.seat ?? null,
      request: message?.type ?? 'unknown',
      reason,
    });
    client.send({ type: 'refused', request: message?.type ?? 'unknown', reason });
  }

  /** A connection closed. */
  disconnect(client: Client): void {
    const place = this.places.get(client);
    if (place === undefined) return;
    this.places.delete(client);
    try {
      place.lobby.disconnect(place.seat);
    } catch (error) {
      this.fail(place.lobby, error, 'disconnect');
    }
  }

  /**
   * Runs every match's timers and closes idle lobbies. Call it about every 100 ms. Matches the bots
   * are finishing share `SERVER.finishingSeconds` of each update, starting one lobby later each time
   * (section 5.1). A lobby everyone has left closes before its game plays on, as nobody can see it.
   */
  update(): void {
    const now = this.host.now();
    const deadline = now + SERVER.finishingSeconds * 1000;
    const lobbies = [...this.lobbies.values()];
    const first = lobbies.length === 0 ? 0 : this.turn++ % lobbies.length;
    for (let i = 0; i < lobbies.length; i++) {
      const lobby = lobbies[(first + i) % lobbies.length]!;
      if (lobby.empty) {
        this.remove(lobby, 'empty');
        continue;
      }
      try {
        lobby.update(deadline);
      } catch (error) {
        this.fail(lobby, error, 'update');
        continue;
      }
      if (lobby.connected) lobby.idleSince = null;
      else if (lobby.over) this.remove(lobby, 'over');
      else if (lobby.idleSince === null) lobby.idleSince = now;
      else if (now - lobby.idleSince >= LOBBY.idleSeconds * 1000) this.remove(lobby, 'idle');
    }
  }

  /** A report on an open lobby's game, with its record (section 13), or null if there is none. */
  report(code: string, error?: unknown): GameReport | null {
    return this.lobbies.get(code.trim().toUpperCase())?.report(this.version, error) ?? null;
  }

  /** Returns the reason a message is refused, or null. */
  private handle(client: Client, message: ClientMessage): string | null {
    if (message.type === 'hello') {
      // Answered whatever its version, so the client can tell which of the two is out of date.
      if (message.protocol === PROTOCOL_VERSION) this.welcomed.add(client);
      else this.welcomed.delete(client);
      client.send({ type: 'welcome', protocol: PROTOCOL_VERSION, build: this.options.build ?? DEV_BUILD });
      return null;
    }
    if (!this.welcomed.has(client)) return OUT_OF_DATE;
    // Answered in a lobby or out of one, and touches nothing else.
    if (message.type === 'ping') {
      client.send({ type: 'pong', id: message.id });
      return null;
    }
    const place = this.places.get(client) ?? null;
    if (message.type === 'create' || message.type === 'join' || message.type === 'rejoin') {
      if (place !== null) return 'Leave your lobby first.';
    } else if (place === null) {
      return "You aren't in a lobby.";
    }
    switch (message.type) {
      case 'create': {
        if ((message.seed !== undefined || message.testStart !== undefined) && this.options.chosenSeeds !== true) return "This server doesn't take chosen seeds.";
        if (this.lobbies.size >= LOBBY.maxLobbies) return 'The server is full. Try again later.';
        if (!this.mayCreate(client)) return 'You are making new games too quickly. Wait a moment.';
        const lobby = new Lobby(this.newCode(), this.host, message.seed ?? this.newSeed(), this.log, message.testStart);
        this.lobbies.set(lobby.code, lobby);
        this.made = lobby;
        this.log({ level: 'info', event: 'lobby-created', lobby: lobby.code, connection: client.id ?? null });
        return this.enter(client, lobby, lobby.join(client, message.name));
      }
      case 'join': {
        const lobby = this.lobbies.get(message.code.trim().toUpperCase());
        if (lobby === undefined) return 'There is no lobby with that code.';
        return this.enter(client, lobby, lobby.join(client, message.name));
      }
      case 'rejoin': {
        const lobby = this.lobbies.get(message.code.trim().toUpperCase());
        if (lobby === undefined) return 'That lobby has closed.';
        const result = lobby.rejoin(client, message.token);
        if (typeof result === 'string') return result;
        if (result.replaced !== null) {
          this.places.delete(result.replaced);
          result.replaced.send({ type: 'left', reason: 'You joined this game from somewhere else.' });
        }
        this.places.set(client, { lobby, seat: result.seat });
        return null;
      }
      case 'start':
        return place!.lobby.start(place!.seat);
      case 'leave':
        this.places.delete(client);
        place!.lobby.leave(place!.seat);
        client.send({ type: 'left', reason: 'You left the lobby.' });
        return null;
      case 'act': {
        const result = place!.lobby.act(place!.seat, message.action);
        return result.ok ? null : result.reason;
      }
      case 'ready': {
        const result = place!.lobby.ready(place!.seat);
        return result.ok ? null : result.reason;
      }
    }
  }

  /** Whether a connection may create another lobby now, counting this one if it may (section 7). */
  private mayCreate(client: Client): boolean {
    const now = this.host.now();
    const recent = (this.creates.get(client) ?? []).filter((at) => now - at < LOBBY.createSeconds * 1000);
    if (recent.length >= LOBBY.creates) return false;
    this.creates.set(client, [...recent, now]);
    return true;
  }

  private enter(client: Client, lobby: Lobby, seat: number | string): string | null {
    if (typeof seat === 'string') return seat;
    this.places.set(client, { lobby, seat });
    return null;
  }

  /**
   * Something threw: logs it, with a report on the lobby's game if there is one, and closes the
   * lobby, whose game can't be trusted to go on. Returns the connections that closing it told.
   */
  private fail(lobby: Lobby | null, error: unknown, where: string): Client[] {
    let report: GameReport | null = null;
    try {
      report = lobby?.report(this.version, error) ?? null;
    } catch (reportError) {
      this.log({ level: 'error', event: 'report-failed', lobby: lobby?.code ?? null, error: errorInfo(reportError) });
    }
    this.log({ level: 'error', event: 'error', where, lobby: lobby?.code ?? null, error: errorInfo(error), report });
    if (lobby === null || !this.lobbies.has(lobby.code)) return [];
    // Everyone with a place in it, such as a connection a rejoin was replacing when it threw.
    const placed = [...this.places].filter(([, place]) => place.lobby === lobby).map(([client]) => client);
    const told = lobby.close(BROKEN_GAME);
    for (const client of placed) {
      if (told.includes(client)) continue;
      client.send({ type: 'left', reason: BROKEN_GAME });
      told.push(client);
    }
    for (const client of told) this.places.delete(client);
    this.remove(lobby, 'error');
    return told;
  }

  private remove(lobby: Lobby, reason: 'over' | 'empty' | 'idle' | 'error'): void {
    this.lobbies.delete(lobby.code);
    for (const [client, place] of this.places) if (place.lobby === lobby) this.places.delete(client);
    this.log({ level: 'info', event: 'lobby-closed', lobby: lobby.code, reason });
  }

  private newCode(): string {
    for (;;) {
      let code = '';
      for (let i = 0; i < LOBBY.codeLength; i++) code += LOBBY.codeAlphabet[Math.floor(this.host.random() * LOBBY.codeAlphabet.length)];
      if (!this.lobbies.has(code)) return code;
    }
  }

  private newSeed(): number {
    return this.options.seed?.() ?? Math.floor(this.host.random() * 0x100000000);
  }
}
