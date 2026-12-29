import type { GameSeed } from '@lotr-tactics/sim';
import type { Account } from './account.js';
import { LOBBY, SERVER } from './config.js';
import type { Host } from './host.js';
import { SILENT, errorInfo, type Logger } from './log.js';
import { FIRST_GAME_ALONE, Lobby, type Client } from './lobby.js';
import { LobbyWatchers, listOpenLobbies } from './open-lobbies.js';
import { DEV_BUILD, PROTOCOL_VERSION, parseClientMessage, type ClientMessage } from './protocol.js';
import type { GameEnd, GameLabel, PlayedGame } from './played-game.js';
import type { GameReport } from './report.js';

export interface LobbiesOptions {
  readonly seed?: () => GameSeed;
  readonly chosenSeeds?: boolean;
  readonly log?: Logger;
  readonly version?: string;
  readonly build?: string;
  readonly onGame?: (game: PlayedGame) => void;
}

export const BROKEN_GAME = 'Something went wrong with this game, and it has ended.';
const SERVER_ERROR = 'Something went wrong on the server.';
const SEED_BYTES = 16;
export const OUT_OF_DATE = 'This page is out of date. Reload it to play.';

export class Lobbies {
  private readonly lobbies = new Map<string, Lobby>();
  private turn = 0;
  private readonly creates = new WeakMap<Client, number[]>();
  private readonly places = new Map<Client, { readonly lobby: Lobby; readonly seat: number }>();
  private readonly log: Logger;
  private readonly version: string;
  private made: Lobby | null = null;
  private readonly welcomed = new WeakSet<Client>();
  private readonly watchers = new LobbyWatchers(() => listOpenLobbies([...this.lobbies.values()]));

  constructor(
    private readonly host: Host,
    private readonly options: LobbiesOptions = {},
  ) {
    this.log = options.log ?? SILENT;
    this.version = options.version ?? 'unknown';
  }

  get count(): number {
    return this.lobbies.size;
  }

  receive(client: Client, text: string): void {
    const message = parseClientMessage(text);
    const before = this.places.get(client)?.lobby ?? null;
    const named = message?.type === 'join' || message?.type === 'rejoin' ? (this.lobbies.get(message.code.trim().toUpperCase()) ?? null) : null;
    this.made = null;
    let reason: string | null;
    try {
      reason = message === null ? "That message isn't understood." : this.handle(client, message);
    } catch (error) {
      const lobby = this.places.get(client)?.lobby ?? before ?? named ?? this.made;
      const told = this.fail(lobby, error, `message:${message?.type ?? 'unknown'}`);
      if (told.includes(client)) return;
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

  disconnect(client: Client): void {
    this.watchers.delete(client);
    const place = this.places.get(client);
    if (place === undefined) return;
    this.places.delete(client);
    try {
      place.lobby.disconnect(place.seat);
    } catch (error) {
      this.fail(place.lobby, error, 'disconnect');
    }
  }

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
      if (lobby.over) this.keep(lobby, 'finished');
      if (lobby.connected) lobby.idleSince = null;
      else if (lobby.over) this.remove(lobby, 'over');
      else if (lobby.idleSince === null) lobby.idleSince = now;
      else if (now - lobby.idleSince >= (lobby.waiting ? LOBBY.waitSeconds : LOBBY.idleSeconds) * 1000) this.remove(lobby, 'idle');
    }
    this.watchers.update(now);
  }

  stop(): void {
    for (const lobby of this.lobbies.values()) this.keep(lobby, 'stopped');
  }

  report(code: string, error?: unknown): GameReport | null {
    return this.lobbies.get(code.trim().toUpperCase())?.report(this.version, error) ?? null;
  }

  gameOf(code: string): GameLabel | null {
    return this.lobbies.get(code.trim().toUpperCase())?.game ?? null;
  }

  claim(token: string, account: Account): boolean | null {
    for (const lobby of this.lobbies.values()) {
      const claimed = lobby.claim(token, account);
      if (claimed !== null) return claimed;
    }
    return null;
  }

  private handle(client: Client, message: ClientMessage): string | null {
    if (message.type === 'hello') {
      if (message.protocol === PROTOCOL_VERSION) this.welcomed.add(client);
      else this.welcomed.delete(client);
      client.send({ type: 'welcome', protocol: PROTOCOL_VERSION, build: this.options.build ?? DEV_BUILD });
      return null;
    }
    if (!this.welcomed.has(client)) return OUT_OF_DATE;
    if (message.type === 'ping') {
      client.send({ type: 'pong', id: message.id });
      return null;
    }
    const place = this.places.get(client) ?? null;
    if (message.type === 'create' || message.type === 'join' || message.type === 'rejoin' || message.type === 'watchLobbies') {
      if (place !== null) return 'Leave your lobby first.';
    } else if (place === null) {
      return "You aren't in a lobby.";
    }
    switch (message.type) {
      case 'create': {
        if ((message.seed !== undefined || message.testStart !== undefined) && this.options.chosenSeeds !== true) return "This server doesn't take chosen seeds.";
        const recent = this.recentCreates(client);
        if (recent.length >= LOBBY.creates) return 'You are making new games too quickly. Wait a moment.';
        if (this.lobbies.size >= LOBBY.maxLobbies && !this.makeRoom()) return 'The server is full. Try again later.';
        this.creates.set(client, [...recent, this.host.now()]);
        const setup = { ...(message.testStart === undefined ? {} : { testStart: message.testStart }), ...(message.firstGame === true ? { firstGame: true } : {}), ...(message.seed === undefined ? {} : { chosenSeed: true }) };
        const lobby = new Lobby(this.newCode(), this.host, message.seed ?? this.newSeed(), this.log, setup);
        this.lobbies.set(lobby.code, lobby);
        this.made = lobby;
        this.log({ level: 'info', event: 'lobby-created', lobby: lobby.code, connection: client.id ?? null });
        return this.enter(client, lobby, lobby.join(client, message.name));
      }
      case 'join': {
        const lobby = this.lobbies.get(message.code.trim().toUpperCase());
        if (lobby === undefined) return 'There is no lobby with that code.';
        if (lobby.firstGame) return FIRST_GAME_ALONE;
        const own = lobby.tokenOf(client.account);
        if (own !== null) return this.rejoin(client, lobby, own);
        return this.enter(client, lobby, lobby.join(client, message.name));
      }
      case 'rejoin': {
        const lobby = this.lobbies.get(message.code.trim().toUpperCase());
        if (lobby === undefined) return 'That lobby has closed.';
        return this.rejoin(client, lobby, message.token);
      }
      case 'watchLobbies':
        this.watchers.add(client);
        return null;
      case 'setOpen':
        return place!.lobby.setOpen(place!.seat, message.open);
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

  private rejoin(client: Client, lobby: Lobby, token: string): string | null {
    const result = lobby.rejoin(client, token);
    if (typeof result === 'string') return result;
    if (result.replaced !== null) {
      this.places.delete(result.replaced);
      result.replaced.send({ type: 'left', reason: 'You joined this game from somewhere else.' });
    }
    return this.enter(client, lobby, result.seat);
  }

  private makeRoom(): boolean {
    const until = this.host.now() - LOBBY.idleSeconds * 1000;
    let longest: Lobby | null = null;
    for (const lobby of this.lobbies.values()) {
      if (lobby.idleSince !== null && lobby.idleSince <= until && lobby.idleSince < (longest?.idleSince ?? Infinity)) longest = lobby;
    }
    if (longest !== null) this.remove(longest, 'idle');
    return longest !== null;
  }

  private recentCreates(client: Client): number[] {
    const now = this.host.now();
    return (this.creates.get(client) ?? []).filter((at) => now - at < LOBBY.createSeconds * 1000);
  }

  private enter(client: Client, lobby: Lobby, seat: number | string): string | null {
    if (typeof seat === 'string') return seat;
    this.watchers.delete(client);
    this.places.set(client, { lobby, seat });
    return null;
  }

  private fail(lobby: Lobby | null, error: unknown, where: string): Client[] {
    let report: GameReport | null = null;
    try {
      report = lobby?.report(this.version, error) ?? null;
    } catch (reportError) {
      this.log({ level: 'error', event: 'report-failed', lobby: lobby?.code ?? null, error: errorInfo(reportError) });
    }
    this.log({ level: 'error', event: 'error', where, lobby: lobby?.code ?? null, game: lobby?.game ?? null, error: errorInfo(error), report });
    if (lobby === null || !this.lobbies.has(lobby.code)) return [];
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
    this.keep(lobby, reason === 'over' ? 'finished' : reason);
    this.lobbies.delete(lobby.code);
    for (const [client, place] of this.places) if (place.lobby === lobby) this.places.delete(client);
    this.log({ level: 'info', event: 'lobby-closed', lobby: lobby.code, reason });
  }

  private keep(lobby: Lobby, end: GameEnd): void {
    const { onGame } = this.options;
    if (onGame === undefined) return;
    try {
      const game = lobby.keep(end, { version: this.version, build: this.options.build ?? DEV_BUILD });
      if (game !== null) onGame(game);
    } catch (error) {
      this.log({ level: 'error', event: 'game-not-kept', lobby: lobby.code, error: errorInfo(error) });
    }
  }

  private newCode(): string {
    for (;;) {
      let code = '';
      for (let i = 0; i < LOBBY.codeLength; i++) code += LOBBY.codeAlphabet[Math.floor(this.host.random() * LOBBY.codeAlphabet.length)];
      if (!this.lobbies.has(code)) return code;
    }
  }

  private newSeed(): GameSeed {
    return this.options.seed?.() ?? Array.from({ length: SEED_BYTES }, () => Math.floor(this.host.random() * 256).toString(16).padStart(2, '0')).join('');
  }
}
