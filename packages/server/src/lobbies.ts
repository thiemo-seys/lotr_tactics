// Every lobby on a server: codes, joining, routing messages and closing idle lobbies
// (docs/server-spec.md sections 7 and 8).

import { LOBBY, SERVER } from './config.js';
import type { Host } from './host.js';
import { Lobby, type Client } from './lobby.js';
import { DEV_BUILD, PROTOCOL_VERSION, parseClientMessage, type ClientMessage } from './protocol.js';

export interface LobbiesOptions {
  /** The seed for each new lobby's game. By default, a random one from the host. */
  readonly seed?: () => number;
  /**
   * Whether `create` may choose its game's seed, to replay a game's start. Off by default, since the
   * seed is hidden information (docs/server-spec.md section 9).
   */
  readonly chosenSeeds?: boolean;
  /** The build id of the client the server serves, sent in `welcome`. By default, `DEV_BUILD`. */
  readonly build?: string;
}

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
  /** Connections whose last `hello` had this protocol version: the only ones heard. */
  private readonly welcomed = new WeakSet<Client>();

  constructor(
    private readonly host: Host,
    private readonly options: LobbiesOptions = {},
  ) {}

  /** Open lobbies. */
  get count(): number {
    return this.lobbies.size;
  }

  /** Handles a message from a connection. Anything that isn't allowed is refused with a reason. */
  receive(client: Client, text: string): void {
    const message = parseClientMessage(text);
    const reason = message === null ? "That message isn't understood." : this.handle(client, message);
    if (reason !== null) client.send({ type: 'refused', request: message?.type ?? 'unknown', reason });
  }

  /** A connection closed. */
  disconnect(client: Client): void {
    const place = this.places.get(client);
    if (place === undefined) return;
    this.places.delete(client);
    place.lobby.disconnect(place.seat);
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
        this.lobbies.delete(lobby.code);
        continue;
      }
      lobby.update(deadline);
      if (lobby.connected) lobby.idleSince = null;
      else if (lobby.over) this.lobbies.delete(lobby.code);
      else if (lobby.idleSince === null) lobby.idleSince = now;
      else if (now - lobby.idleSince >= LOBBY.idleSeconds * 1000) this.lobbies.delete(lobby.code);
    }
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
    const place = this.places.get(client) ?? null;
    if (message.type === 'create' || message.type === 'join' || message.type === 'rejoin') {
      if (place !== null) return 'Leave your lobby first.';
    } else if (place === null) {
      return "You aren't in a lobby.";
    }
    switch (message.type) {
      case 'create': {
        if (message.seed !== undefined && this.options.chosenSeeds !== true) return "This server doesn't take chosen seeds.";
        if (this.lobbies.size >= LOBBY.maxLobbies) return 'The server is full. Try again later.';
        if (!this.mayCreate(client)) return 'You are making new games too quickly. Wait a moment.';
        const lobby = new Lobby(this.newCode(), this.host, message.seed ?? this.newSeed());
        this.lobbies.set(lobby.code, lobby);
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
